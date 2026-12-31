import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import Customer from "@/models/Customer";
import { generateBill } from "@/lib/generate-bill";

export const maxDuration = 300;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  return !!secret && request.headers.get("authorization") === `Bearer ${secret}`;
}

// The billing engine stores Indian calendar dates as UTC date labels.
function indianDate() {
  return new Date(Date.now() + 330 * 60_000);
}

export async function GET(request: Request) {
  if (!authorized(request)) return new NextResponse(null, { status: 401 });
  const today = indianDate();
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  if (today.getUTCDate() !== lastDay) {
    return NextResponse.json({ success: true, skipped: "Not month-end in India" });
  }
  return runBilling(year, month);
}

// Authenticated manual retry. With no body, use the previous month.
export async function POST(request: Request) {
  if (!authorized(request)) return new NextResponse(null, { status: 401 });
  const text = await request.text();
  let body;
  try {
    body = JSON.parse(text || "{}");
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (body && typeof body === "object" && !Array.isArray(body)) {
    if (!Object.keys(body).length) {
      const today = indianDate();
      today.setUTCDate(0);
      return runBilling(today.getUTCFullYear(), today.getUTCMonth());
    }
    const year = Number(body.year);
    const month = Number(body.month);
    if (Number.isInteger(year) && year >= 2000 && year <= 9999 &&
        Number.isInteger(month) && month >= 1 && month <= 12) {
      return runBilling(year, month - 1);
    }
  }
  return NextResponse.json({ error: "Supply a year and month (1–12)." }, { status: 400 });
}

async function runBilling(targetYear: number, targetMonth: number) {
  try {
    await connectToDatabase();

    // Determine exact business date range for the target month
    // E.g., August 2026 -> 2026-08-01 00:00:00 to 2026-08-31 23:59:59.999
    const start = new Date(Date.UTC(targetYear, targetMonth, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(targetYear, targetMonth + 1, 0, 23, 59, 59, 999));

    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    const monthName = monthNames[targetMonth];
    const periodString = `${monthName} ${targetYear}`;

    const activeCustomers = await Customer.find({ status: "active" }).select("_id name");
    const generatedBills = [];
    const failedCustomerIds: string[] = [];
    const skippedCustomers: string[] = [];

    for (const customer of activeCustomers) {
      const response = await generateBill({
        customerId: customer._id.toString(),
        startDate: start.toISOString().slice(0, 10),
        endDate: end.toISOString().slice(0, 10),
        previousBillMode: "separate",
        notes: "Automated Monthly Bill - " + periodString,
      }, start.toISOString().slice(0, 7).replace("-", ""));
      const bill = await response.json();
      if ((response.status === 409 && bill.alreadyBilledResult) || response.status === 422) {
        skippedCustomers.push(customer.name);
        continue;
      }
      if (!response.ok) {
        failedCustomerIds.push(customer._id.toString());
        console.error("Monthly bill failed", customer._id, response.status, bill.error);
        continue;
      }
      generatedBills.push({
        billId: bill._id,
        billNumber: bill.billNumber,
        customerName: customer.name,
        finalTotal: bill.finalTotal,
      });
    }

    const success = failedCustomerIds.length === 0;
    return NextResponse.json({
      success,
      failedCustomerIds,
      period: periodString,
      generatedCount: generatedBills.length,
      skippedCount: skippedCustomers.length,
      generatedBills,
      skippedCustomers,
    }, { status: success ? 200 : 500 });
  } catch (error) {
    console.error("Automated Monthly Billing Cron Error:", error);
    return NextResponse.json({ error: "Monthly billing failed" }, { status: 500 });
  }
}
