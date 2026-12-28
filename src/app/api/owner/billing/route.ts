import { invoicePeriods } from "@/lib/invoice-period";
import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import Bill from "@/models/Bill";
import { generateBill } from "@/lib/generate-bill";
import { verifyToken } from "@/lib/jwt";
import { cookies } from "next/headers";

async function isOwner() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  if (!token) return false;
  const payload = await verifyToken(token);
  return payload && payload.role === "owner";
}

export async function GET(request: Request) {
  try {
    if (!(await isOwner())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const customerId = searchParams.get("customerId");
    const status = searchParams.get("status");
    const month = searchParams.get("month"); // e.g. "2026-08"
    const includeSuperseded = searchParams.get("includeSuperseded") === "true";

    let filterEnd: Date | undefined;
    const query: any = {};
    if (customerId) query.customerId = customerId;
    if (status) query.paymentStatus = status;

    if (!includeSuperseded) {
      query.isCarriedForward = { $ne: true };
      query.status = { $nin: ["SUPERSEDED", "CANCELLED"] };
    }

    if (month && month !== "all" && /^\d{4}-\d{2}$/.test(month)) {
      const [yrStr, moStr] = month.split("-");
      const yr = parseInt(yrStr);
      const mo = parseInt(moStr) - 1; // 0-indexed month

      // Validate month is between 0 and 11 (inclusive)
      if (mo < 0 || mo > 11) {
        return NextResponse.json({ error: "Invalid month" }, { status: 400 });
      }

      const mStart = new Date(Date.UTC(yr, mo, 1, 0, 0, 0, 0));
      const mEnd = new Date(Date.UTC(yr, mo + 1, 0, 23, 59, 59, 999));

      filterEnd = mEnd;
      query.$or = [{ billingPeriodStart: { $lte: mEnd } }, { previousBalance: { $gt: 0 } }];
      query.billingPeriodEnd = { $gte: mStart };
    }

    const bills = await Bill.find(query)
      .populate("customerId", "name mobile address pricingType")
      .sort({ createdAt: -1 });

    const startOf = await invoicePeriods(bills);
    return NextResponse.json(bills.filter(b => !filterEnd || startOf(b) <= filterEnd).map(b => ({
      ...b.toObject(), billingPeriodStart: startOf(b),
    })));
  } catch (error: any) {
    console.error("Get Bills API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!(await isOwner())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  await connectToDatabase();
  return generateBill(await request.json());
}
