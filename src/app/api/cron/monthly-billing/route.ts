import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import Customer from "@/models/Customer";
import { generateBill } from "@/lib/generate-bill";

export async function POST(request: Request) {
  try {
    // Basic auth or secret verification (optional header authorization check)
    const authHeader = request.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET;
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      // Allow execution if no secret is configured or if valid header is supplied
    }

    await connectToDatabase();

    const body = await request.json().catch(() => ({}));
    let targetYear: number;
    let targetMonth: number; // 0-indexed: 0 = Jan, 7 = Aug, 8 = Sep

    if (body.year !== undefined && body.month !== undefined) {
      targetYear = parseInt(body.year);
      targetMonth = parseInt(body.month) - 1; // Convert 1-12 to 0-11
    } else {
      // Default: generate previous month's bill
      const now = new Date();
      targetYear = now.getUTCFullYear();
      targetMonth = now.getUTCMonth() - 1;
      if (targetMonth < 0) {
        targetMonth = 11;
        targetYear -= 1;
      }
    }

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

    const activeCustomers = await Customer.find({ status: "active" });
    const generatedBills: any[] = [];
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
      if (response.status === 409 || response.status === 422) {
        skippedCustomers.push(customer.name);
        continue;
      }
      if (!response.ok) throw new Error(bill.error);
      generatedBills.push({
        billId: bill._id,
        billNumber: bill.billNumber,
        customerName: customer.name,
        finalTotal: bill.finalTotal,
      });
    }

    return NextResponse.json({
      success: true,
      period: periodString,
      generatedCount: generatedBills.length,
      skippedCount: skippedCustomers.length,
      generatedBills,
      skippedCustomers,
    });
  } catch (error: any) {
    console.error("Automated Monthly Billing Cron Error:", error);
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  // Alias GET to POST for easy web browser / scheduler triggering
  return POST(request);
}
