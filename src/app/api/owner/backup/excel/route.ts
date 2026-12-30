import { PassThrough, Readable } from "node:stream";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/jwt";
import { connectToDatabase } from "@/lib/db";
import { writeCustomerWorkbook } from "@/lib/customer-workbook";
import { excelPeriod } from "@/lib/excel-period";
import Customer from "@/models/Customer";
import DailyMealRecord from "@/models/DailyMealRecord";
import DailyMealItem from "@/models/DailyMealItem";
import Holiday from "@/models/Holiday";

export const maxDuration = 300;

export async function GET(request: Request) {
  const token = (await cookies()).get("token")?.value;
  if (!token || (await verifyToken(token))?.role !== "owner") {
    return Response.json({ error: "Sign in as the owner to download records." }, { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const period = excelPeriod(params);
  if (!period) {
    return Response.json({ error: "Choose a valid end date within the selected period." }, { status: 400 });
  }
  const ids = params.getAll("customerId");
  const [customerId] = ids;
  if (ids.length > 1 || (ids.length && !/^[a-f\d]{24}$/i.test(customerId))) {
    return Response.json({ error: "Invalid customer." }, { status: 400 });
  }

  try {
    await connectToDatabase();
    const customers = await Customer.find(customerId ? { _id: customerId } : {})
      .select("name mobile")
      .sort({ name: 1, _id: 1 }).lean();
    if (customerId && !customers.length) {
      return Response.json({ error: "Customer no longer exists." }, { status: 404 });
    }

    const filter = {
      ...(customerId ? { customerId } : {}),
      date: { $lte: period.end, ...(period.start && { $gte: period.start }) },
    };
    const holidays = await Holiday.find({
      ...(customerId && { customerId: { $in: [customerId, null] } }),
      startDate: { $lte: period.end },
      ...(period.start && { endDate: { $gte: period.start } }),
    }).sort({ customerId: 1, startDate: 1 }).lean();
    const order = { customerId: 1, date: 1 } as const;
    const output = new PassThrough();
    const stream = Readable.toWeb(output) as ReadableStream<Uint8Array>;
    // Queries are async iterables. Each starts when the writer reaches its sheet.
    writeCustomerWorkbook(output, {
      customers, holidays, month: period.month, through: period.through,
      meals: DailyMealRecord.find(filter).sort(order).lean(),
      extras: DailyMealItem.find(filter).sort(order).lean(),
    }).catch(error => {
      console.error("Excel export failed", error);
      output.destroy(new Error("Incomplete Excel export"));
    });

    const scope = customerId ? `customer-${customerId}` : "all-customers";
    const dates = period.month ? `${period.month}-01-to-${period.through}` : `through-${period.through}`;
    return new Response(stream, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="mess-${scope}-${dates}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Could not start Excel export", error);
    return Response.json({ error: "Could not load records. Please try again." }, { status: 500 });
  }
}
