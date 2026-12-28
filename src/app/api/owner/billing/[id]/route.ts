import { invoicePeriods } from "@/lib/invoice-period";
import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import Bill, { type IMealDetail, type IExtraItemDetail } from "@/models/Bill";
import Payment from "@/models/Payment";
import Customer from "@/models/Customer";
import DailyMealRecord from "@/models/DailyMealRecord";
import DailyMealItem from "@/models/DailyMealItem";
import { verifyToken } from "@/lib/jwt";
import { cookies } from "next/headers";
import { getBillDetailedLogs } from "@/lib/billing-helper";

async function isOwner() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  if (!token) return false;
  const payload = await verifyToken(token);
  return payload && payload.role === "owner";
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await connectToDatabase();

    const bill = await Bill.findById(id).populate("customerId", "name mobile address");
    if (!bill) {
      return NextResponse.json({ error: "Bill not found" }, { status: 404 });
    }

    const dailyRecords = await getBillDetailedLogs(
      bill.customerId._id.toString(),
      bill.billingPeriodStart,
      bill.billingPeriodEnd,
      bill._id.toString()
    );

    const startOf = await invoicePeriods([bill]);
    return NextResponse.json({
      ...bill.toObject(),
      billingPeriodStart: startOf(bill),
      dailyRecords,
    });
  } catch (error: any) {
    console.error("Get Bill Detail API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await isOwner())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const { id } = await params;
    await connectToDatabase();

    // 1. Fetch the bill first to get customer details
    const bill = await Bill.findById(id);
    if (bill?.isCarriedForward) {
      return NextResponse.json({ error: "This balance has moved to a newer invoice. Open the current bill instead." }, { status: 409 });
    }
    if (!bill) {
      return NextResponse.json({ error: "Bill not found" }, { status: 404 });
    }

    // 2. Unlock all associated meals and extra items back to UNBILLED
    await DailyMealRecord.updateMany(
      { billId: bill._id },
      { $set: { billingStatus: "UNBILLED", billId: null } }
    );
    await DailyMealItem.updateMany(
      { billId: bill._id },
      { $set: { billingStatus: "UNBILLED", billId: null } }
    );

    // For legacy invoices without links, restore only an unambiguous matching balance.
    const restore = { $set: { isCarriedForward: false }, $unset: { carriedForwardTo: 1 } };
    if (bill.previousBalance > 0) {
      const restored = await Bill.updateMany({ customerId: bill.customerId, carriedForwardTo: bill._id }, restore);
      if (!restored.matchedCount) {
        const legacy = await Bill.find({
          customerId: bill.customerId, isCarriedForward: true, carriedForwardTo: null,
          billingPeriodEnd: { $lt: bill.billingPeriodStart }, createdAt: { $lt: bill.createdAt },
          status: { $nin: ["SUPERSEDED", "CANCELLED"] },
        });
        if (legacy.length === 1 && legacy[0].finalTotal - legacy[0].amountPaid === bill.previousBalance) {
          await Bill.updateOne({ _id: legacy[0]._id }, restore);
        }
      }
    }

    // Restore advance credit allocations before deleting the bill
    const appliedAdvances = await Payment.find({ "allocations.billId": bill._id });
    let totalCreditRestored = 0;
    for (const adv of appliedAdvances) {
      const allocation = adv.allocations.find((a: any) => a.billId.toString() === bill._id.toString());
      if (allocation) {
        totalCreditRestored += allocation.amountApplied;
        adv.remainingAmount += allocation.amountApplied;
        adv.allocations = adv.allocations.filter((a: any) => a.billId.toString() !== bill._id.toString());
        await adv.save();
      }
    }
    const { syncCustomerAdvanceBalance } = await import("@/lib/billing-helper");
    await syncCustomerAdvanceBalance(bill.customerId.toString());

    // 4. Delete payments registered for this bill
    await Payment.deleteMany({ billId: bill._id });

    // 5. Delete the bill document
    await Bill.findByIdAndDelete(id);

    return NextResponse.json({ success: true, message: "Bill deleted successfully" });
  } catch (error: any) {
    console.error("Delete Bill API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await isOwner())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const { id } = await params;
    const { paymentStatus } = await request.json();

    if (paymentStatus !== "paid" && paymentStatus !== "pending") {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    await connectToDatabase();

    const bill = await Bill.findById(id);
    if (bill?.isCarriedForward) {
      return NextResponse.json({ error: "This balance has moved to a newer invoice. Open the current bill instead." }, { status: 409 });
    }
    if (!bill) {
      return NextResponse.json({ error: "Bill not found" }, { status: 404 });
    }

    if (paymentStatus === "paid") {
      const diff = bill.finalTotal - bill.amountPaid;
      if (diff > 0) {
        await Payment.create({
          customerId: bill.customerId,
          billId: bill._id,
          amount: diff,
          paymentDate: new Date(),
          paymentMode: "cash",
          notes: "Settled directly from Invoice details page",
        });
      }
      bill.amountPaid = bill.finalTotal;
      bill.paymentStatus = "paid";
    } else {
      await Payment.deleteMany({ billId: bill._id });
      bill.amountPaid = 0;
      bill.paymentStatus = "pending";
    }

    await bill.save();

    return NextResponse.json({ success: true, bill });
  } catch (error: any) {
    console.error("Update Bill Status API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await isOwner())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();
    const { mealDetails, extraItemsDetails, discount, advancePayment, previousBalance, adjustmentReason, notes } = body;

    await connectToDatabase();
    const bill = await Bill.findById(id);
    if (bill?.isCarriedForward) {
      return NextResponse.json({ error: "This balance has moved to a newer invoice. Open the current bill instead." }, { status: 409 });
    }
    if (!bill) {
      return NextResponse.json({ error: "Bill not found" }, { status: 404 });
    }

    // Superseded bills are read-only — the active bill for the period must be edited instead
    if (bill.status === "SUPERSEDED") {
      return NextResponse.json(
        { error: "This bill has been superseded and is read-only. Please edit the current active bill for this billing period." },
        { status: 400 }
      );
    }

    if (bill.status === "CANCELLED") {
      return NextResponse.json(
        { error: "This bill has been cancelled and cannot be edited." },
        { status: 400 }
      );
    }

    // 1. Calculate new amounts
    const mealsTotal = mealDetails.reduce((sum: number, m: any) => sum + (m.quantity * m.rate), 0);
    const extrasTotal = extraItemsDetails.reduce((sum: number, e: any) => sum + (e.quantity * e.rate), 0);
    
    const disc = parseFloat(discount || 0);
    const adv = parseFloat(advancePayment || 0);
    const prevBal = parseFloat(previousBalance || 0);
    
    if (prevBal !== bill.previousBalance) {
      return NextResponse.json({ error: "The balance from earlier invoices cannot be edited manually." }, { status: 409 });
    }
    const newSubtotal = mealsTotal + extrasTotal + prevBal;
    const newFinalTotal = Math.max(0, newSubtotal - disc - adv);

    // If originalTotal is not set yet, set it to the current finalTotal
    if (!bill.originalTotal) {
      bill.originalTotal = bill.finalTotal;
    }

    // 2. Identify changes for audit trail
    const changes: any[] = [];

    // Compare mealDetails
    const oldMealMap = new Map(bill.mealDetails.map((m: any) => [m.type, m]));
    const newMealMap = new Map<string, IMealDetail>(mealDetails.map((m: any) => [m.type, m]));

    const allTypes = Array.from(new Set([...oldMealMap.keys(), ...newMealMap.keys()]));
    allTypes.forEach((type) => {
      const oldItem = oldMealMap.get(type);
      const newItem = newMealMap.get(type);

      const oldQty = oldItem ? oldItem.quantity : 0;
      const newQty = newItem ? newItem.quantity : 0;
      const oldRate = oldItem ? oldItem.rate : 0;
      const newRate = newItem ? newItem.rate : 0;
      const oldAmt = oldItem ? oldItem.amount : 0;
      const newAmt = newItem ? newItem.amount : 0;

      if (oldQty !== newQty || oldRate !== newRate) {
        changes.push({
          itemName: type.replace("_", " "),
          oldQty,
          newQty,
          oldRate,
          newRate,
          oldAmount: oldAmt,
          newAmount: newAmt,
        });
      }
    });

    // Compare extraItemsDetails
    const oldExtraMap = new Map(bill.extraItemsDetails.map((e: any) => [e.name, e]));
    const newExtraMap = new Map<string, IExtraItemDetail>(extraItemsDetails.map((e: any) => [e.name, e]));

    const allExtraNames = Array.from(new Set([...oldExtraMap.keys(), ...newExtraMap.keys()]));
    allExtraNames.forEach((name) => {
      const oldItem = oldExtraMap.get(name);
      const newItem = newExtraMap.get(name);

      const oldQty = oldItem ? oldItem.quantity : 0;
      const newQty = newItem ? newItem.quantity : 0;
      const oldRate = oldItem ? oldItem.rate : 0;
      const newRate = newItem ? newItem.rate : 0;
      const oldAmt = oldItem ? oldItem.amount : 0;
      const newAmt = newItem ? newItem.amount : 0;

      if (oldQty !== newQty || oldRate !== newRate) {
        changes.push({
          itemName: name,
          oldQty,
          newQty,
          oldRate,
          newRate,
          oldAmount: oldAmt,
          newAmount: newAmt,
        });
      }
    });

    // Check if other fields changed
    if (bill.discount !== disc) {
      changes.push({
        itemName: "Discount",
        oldQty: 1,
        newQty: 1,
        oldRate: bill.discount,
        newRate: disc,
        oldAmount: bill.discount,
        newAmount: disc,
      });
    }
    if (bill.advancePayment !== adv) {
      changes.push({
        itemName: "Advance Applied",
        oldQty: 1,
        newQty: 1,
        oldRate: bill.advancePayment,
        newRate: adv,
        oldAmount: bill.advancePayment,
        newAmount: adv,
      });
    }
    if (bill.previousBalance !== prevBal) {
      changes.push({
        itemName: "Previous Balance",
        oldQty: 1,
        newQty: 1,
        oldRate: bill.previousBalance,
        newRate: prevBal,
        oldAmount: bill.previousBalance,
        newAmount: prevBal,
      });
    }

    // 3. Save audit log record
    const auditRecord = {
      changedBy: "Owner",
      changedAt: new Date(),
      reason: adjustmentReason || "Invoice corrected by owner",
      originalAmount: bill.originalTotal,
      adjustmentAmount: newFinalTotal - bill.originalTotal,
      finalAmount: newFinalTotal,
      changes,
    };

    bill.adjustmentHistory.push(auditRecord);

    // Handle advance payment re-allocation if it has changed
    if (bill.advancePayment !== adv) {
      const { releaseBillAdvanceAllocations, syncCustomerAdvanceBalance } = await import("@/lib/billing-helper");
      await releaseBillAdvanceAllocations(bill._id);
      await syncCustomerAdvanceBalance(bill.customerId.toString());

      const customer = await Customer.findById(bill.customerId);
      const availableCredit = Math.max(0, customer?.advanceBalance || 0);

      if (adv > availableCredit) {
        return NextResponse.json(
          { error: `Requested advance credit (₹${adv}) exceeds available credit (₹${availableCredit}).` },
          { status: 400 }
        );
      }

      if (customer && adv > 0) {
        let creditNeeded = adv;
        const activeAdvances = await Payment.find({
          customerId: customer._id,
          paymentType: "ADVANCE",
          remainingAmount: { $gt: 0 },
        }).sort({ paymentDate: 1 });

        for (const advPay of activeAdvances) {
          if (creditNeeded <= 0) break;
          const toAllocate = Math.min(advPay.remainingAmount, creditNeeded);
          advPay.remainingAmount -= toAllocate;
          advPay.allocations.push({
            billId: bill._id,
            amountApplied: toAllocate,
            appliedAt: new Date(),
          });
          await advPay.save();
          creditNeeded -= toAllocate;
        }
      }
    }

    // 4. Update Bill document
    bill.mealDetails = mealDetails;
    bill.extraItemsDetails = extraItemsDetails;
    bill.discount = disc;
    bill.advancePayment = adv;
    bill.previousBalance = prevBal;
    bill.finalTotal = newFinalTotal;
    bill.adjustmentAmount = newFinalTotal - bill.originalTotal;
    bill.isAdjusted = true;
    bill.adjustmentReason = adjustmentReason || bill.adjustmentReason;
    if (notes !== undefined) bill.notes = notes;

    // Handle Overpayment: Convert excess paid amount into customer advance credit (FEAT-008)
    if (bill.amountPaid > newFinalTotal && newFinalTotal > 0) {
      const excessCredit = bill.amountPaid - newFinalTotal;
      const custObj = await Customer.findById(bill.customerId);
      if (custObj) {
        custObj.advanceBalance = (custObj.advanceBalance || 0) + excessCredit;
        await custObj.save();

        await Payment.create({
          customerId: custObj._id,
          amount: excessCredit,
          paymentType: "ADVANCE",
          paymentDate: new Date(),
          paymentMode: "other",
          notes: `Excess credit converted from bill adjustment on #${bill.billNumber} (${adjustmentReason || "Invoice corrected"})`,
          remainingAmount: excessCredit,
          allocations: [],
        });
      }
      bill.amountPaid = newFinalTotal;
      bill.paymentStatus = "paid";
    } else if (bill.amountPaid >= newFinalTotal || newFinalTotal === 0) {
      bill.paymentStatus = "paid";
    } else if (bill.amountPaid > 0) {
      bill.paymentStatus = "partially_paid";
    } else {
      bill.paymentStatus = "pending";
    }

    await bill.save();

    // Authoritative sync of customer's available advance balance
    const { syncCustomerAdvanceBalance } = await import("@/lib/billing-helper");
    await syncCustomerAdvanceBalance(bill.customerId.toString());

    return NextResponse.json({ success: true, bill });
  } catch (error: any) {
    console.error("Edit Bill API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
