import { invoicePeriods } from "@/lib/invoice-period";
import { NextResponse } from "next/server";
import Bill, { type IMealDetail, type IExtraItemDetail } from "@/models/Bill";
import Payment from "@/models/Payment";
import Customer from "@/models/Customer";
import DailyMealRecord, { type IDailyMealRecord } from "@/models/DailyMealRecord";
import DailyMealItem from "@/models/DailyMealItem";
import Holiday from "@/models/Holiday";
import Notification from "@/models/Notification";
import mongoose from "mongoose";
import { syncCustomerAdvanceBalance } from "@/lib/billing-helper";

interface DateInterval {
  start: Date;
  end: Date;
}

function mergeIntervals(intervals: DateInterval[]): DateInterval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.start.getTime() - b.start.getTime());
  const merged: DateInterval[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i];
    const last = merged[merged.length - 1];
    const lastEndPlusOne = new Date(last.end);
    lastEndPlusOne.setUTCDate(lastEndPlusOne.getUTCDate() + 1);
    if (current.start <= lastEndPlusOne) {
      if (current.end > last.end) {
        last.end = current.end;
      }
    } else {
      merged.push(current);
    }
  }
  return merged;
}

function subtractIntervals(selected: DateInterval, billed: DateInterval[]): DateInterval[] {
  const unbilled: DateInterval[] = [];
  let currentStart = new Date(selected.start);
  for (const interval of billed) {
    if (interval.end < currentStart) {
      continue;
    }
    if (interval.start > selected.end) {
      break;
    }
    if (interval.start > currentStart) {
      const gapEnd = new Date(interval.start);
      gapEnd.setUTCDate(gapEnd.getUTCDate() - 1);
      unbilled.push({ start: new Date(currentStart), end: gapEnd });
    }
    const nextStart = new Date(interval.end);
    nextStart.setUTCDate(nextStart.getUTCDate() + 1);
    currentStart = nextStart;
  }
  if (currentStart <= selected.end) {
    unbilled.push({ start: new Date(currentStart), end: new Date(selected.end) });
  }
  return unbilled;
}

function formatIntervals(intervals: DateInterval[]): string {
  if (intervals.length === 0) return "None";
  const formatDate = (d: Date) => {
    return d.toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
  };
  return intervals
    .map((val) => {
      if (val.start.getTime() === val.end.getTime()) {
        return formatDate(val.start);
      }
      return `${formatDate(val.start)} – ${formatDate(val.end)}`;
    })
    .join(", ");
}

type MealTallyMap = Record<IMealDetail["type"], { quantity: number; sumRates: number }>;

function calculateMealTallyV2(
  mealRecords: IDailyMealRecord[],
  isHoliday: (date: Date) => boolean
): MealTallyMap {
  return mealRecords.reduce(
    (tally: MealTallyMap, rec) => {
      if (isHoliday(new Date(rec.date))) {
        return tally;
      }

      if (rec.morningMeal === "full") {
        tally.morning_full.quantity += 1;
        tally.morning_full.sumRates += rec.morningPrice;
      } else if (rec.morningMeal === "half") {
        tally.morning_half.quantity += 1;
        tally.morning_half.sumRates += rec.morningPrice;
      }

      if (rec.nightMeal === "full") {
        tally.night_full.quantity += 1;
        tally.night_full.sumRates += rec.nightPrice;
      } else if (rec.nightMeal === "half") {
        tally.night_half.quantity += 1;
        tally.night_half.sumRates += rec.nightPrice;
      }

      return tally;
    },
    {
      morning_full: { quantity: 0, sumRates: 0 },
      morning_half: { quantity: 0, sumRates: 0 },
      night_full: { quantity: 0, sumRates: 0 },
      night_half: { quantity: 0, sumRates: 0 },
    }
  );
}

interface BillRequest {
  customerId: string;
  startDate: string;
  endDate: string;
  discount?: number;
  advancePayment?: number;
  notes?: string;
  preview?: boolean;
  expectedPeriod?: string;
  previousBillMode?: "combine" | "separate";
}

export async function generateBill(body: BillRequest, automatedMonth?: string) {
  let session: mongoose.ClientSession | null = null;
  const locks = mongoose.connection.getClient().db().collection("billingLocks");
  const token = new mongoose.Types.ObjectId();
  let locked = false;
  try {
    const { customerId, startDate, endDate, discount, advancePayment, notes, preview } = body;

    if (!customerId || !startDate || !endDate) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const start = new Date(`${startDate}T00:00:00.000Z`);
    const end = new Date(`${endDate}T23:59:59.999Z`);

    if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) {
      return NextResponse.json({ error: "Invalid billing period dates" }, { status: 400 });
    }

    if (!mongoose.isObjectIdOrHexString(customerId)) {
      return NextResponse.json({ error: "Invalid customer" }, { status: 400 });
    }
    const customer = await Customer.findById(customerId);
    if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });

    // Serialize manual and scheduled generation even on standalone MongoDB.
    if (!preview) {
      try {
        await locks.updateOne(
          { _id: customer._id, expiresAt: { $lte: new Date() } },
          { $set: { token, expiresAt: new Date(Date.now() + 300000) } },
          { upsert: true }
        );
        locked = true;
      } catch (err) {
        if ((err as { code?: number }).code !== 11000) throw err;
        return NextResponse.json({ error: "A bill is being generated for this customer. Refresh and try again." }, { status: 409 });
      }
    }

    const existingActiveBills = await Bill.find({
      customerId,
      billingPeriodStart: { $lte: end },
      billingPeriodEnd: { $gte: start },
      status: { $nin: ["SUPERSEDED", "CANCELLED"] },
    }).sort({ billingPeriodStart: 1 });

    // Interval arithmetic uses inclusive UTC midnights. Stored invoice ends are 23:59:59.999.
    const lastDay = new Date(end);
    lastDay.setUTCHours(0, 0, 0, 0);
    const billed = mergeIntervals(existingActiveBills.map(b => ({
      start: new Date(Math.max(+start, new Date(b.billingPeriodStart).setUTCHours(0, 0, 0, 0))),
      end: new Date(Math.min(+lastDay, new Date(b.billingPeriodEnd).setUTCHours(0, 0, 0, 0))),
    })));
    const gaps = subtractIntervals({ start, end: lastDay }, billed);
    const includes = (range: DateInterval, date: Date) =>
      date >= range.start && date.getTime() < range.end.getTime() + 86400000;

    // 3. Fetch all holidays in this period (global OR customer-specific)
    const holidays = await Holiday.find({
      $or: [
        { customerId: null },
        { customerId },
      ],
      startDate: { $lte: end },
      endDate: { $gte: start },
    });

    const isHoliday = (date: Date) => {
      const dTime = date.getTime();
      return holidays.some((h) => {
        const hStart = new Date(h.startDate);
        hStart.setUTCHours(0, 0, 0, 0);
        const hEnd = new Date(h.endDate);
        hEnd.setUTCHours(23, 59, 59, 999);
        return dTime >= hStart.getTime() && dTime <= hEnd.getTime();
      });
    };

    // 4. Fetch ALL daily meal records and extra items in this date range
    const allMealRecords = await DailyMealRecord.find({
      customerId,
      date: { $gte: start, $lte: end },
    });

    const allExtraItems = await DailyMealItem.find({
      customerId,
      date: { $gte: start, $lte: end },
    });

    const aggregateMealsV2 = (records: IDailyMealRecord[]): IMealDetail[] => {
      const tally = calculateMealTallyV2(records, isHoliday);
      const details: IMealDetail[] = [];
      for (const type of Object.keys(tally) as Array<keyof MealTallyMap>) {
        const { quantity, sumRates } = tally[type];
        if (quantity === 0) continue;
        const rate = Math.round((sumRates / quantity) * 100) / 100;
        details.push({ type, quantity, rate, amount: quantity * rate });
      }
      return details;
    };

    // Reusable function to aggregate extra items into details format
    const aggregateExtras = (items: typeof allExtraItems) => {
      const details = new Map<string, IExtraItemDetail>();
      for (const { name, price, quantity } of items) {
        const key = JSON.stringify([name, price]);
        const detail = details.get(key) ?? { name, quantity: 0, rate: price, amount: 0 };
        detail.quantity += quantity;
        detail.amount = detail.quantity * price;
        details.set(key, detail);
      }
      return Array.from(details.values());
    };

    const meals = allMealRecords.filter(r => !isHoliday(r.date) &&
      (r.morningMeal !== "none" || r.nightMeal !== "none"));
    const extras = allExtraItems.filter(r => !isHoliday(r.date) && r.quantity > 0);
    // A period can contain a late entry even when the whole month was invoiced.
    const linked = (r: { billId?: mongoose.Types.ObjectId | null; billingStatus?: string }) =>
      Boolean(r.billId) || r.billingStatus === "BILLED";
    const unbilledMeals = meals.filter(r => !linked(r));
    const unbilledExtras = extras.filter(r => !linked(r));
    const additions = [...unbilledMeals, ...unbilledExtras];
    const days = (items: { date: Date }[]) => mergeIntervals(items.map(({ date }) => {
      const day = new Date(date);
      day.setUTCHours(0, 0, 0, 0);
      return { start: day, end: day };
    }));
    const addedDays = days(additions);
    const lateDays = days(additions.filter(r => billed.some(b => includes(b, r.date))));
    const openPeriods = gaps.filter(g => additions.some(r => includes(g, r.date)));
    const chargeable = mergeIntervals([...openPeriods, ...lateDays]);
    const range = chargeable[0];
    const totalMealDetails = aggregateMealsV2(unbilledMeals);
    const totalExtraItemsDetails = aggregateExtras(unbilledExtras);
    const sum = (items: { amount: number }[]) => items.reduce((total, item) => total + item.amount, 0);
    const unbilledConsumption = sum(totalMealDetails) + sum(totalExtraItemsDetails);
    const alreadyBilled = sum(aggregateMealsV2(meals.filter(linked))) + sum(aggregateExtras(extras.filter(linked)));
    const summary = {
      existingBills: existingActiveBills,
      alreadyBilledDatesRange: formatIntervals(days([...meals.filter(linked), ...extras.filter(linked)])),
      unbilledDatesRange: formatIntervals(addedDays),
      alreadyBilled,
      unbilledConsumption,
      totalConsumption: alreadyBilled + unbilledConsumption,
    };
    if (!range || unbilledConsumption <= 0) {
      const duplicate = existingActiveBills.length > 0;
      return NextResponse.json({
        ...summary, preview: !!preview, alreadyBilledResult: duplicate,
        error: duplicate ? "Duplicate bill. No new meals or extras to bill." : "No billable meals or extras in this period.",
      }, { status: preview ? 200 : duplicate ? 409 : 422 });
    }
    // Keep payments and carried balances on their original invoices.
    const midnight = (date: Date) => new Date(new Date(date).setUTCHours(0, 0, 0, 0));
    const pending = existingActiveBills.filter(b => b.paymentStatus === "pending" &&
      b.amountPaid === 0 && !b.isCarriedForward);
    const candidates = pending.filter(b => {
      const interval = { start: midnight(b.billingPeriodStart), end: midnight(b.billingPeriodEnd) };
      return existingActiveBills.length === 1 || additions.every(r => includes(interval, r.date));
    });
    const target = candidates.length === 1 ? candidates[0] : undefined;
    const supplement = !target && existingActiveBills.length > 0;
    if (openPeriods.length > 1 && !target) {
      return NextResponse.json({ error: "Existing bills split the range. Select one unbilled period at a time. " + formatIntervals(openPeriods) }, { status: 409 });
    }
    const invoiceStart = new Date(Math.min(+range.start, +(target?.billingPeriodStart ?? range.start)));
    const last = chargeable[chargeable.length - 1].end;
    const invoiceEnd = new Date(Math.max(+last, +(target?.billingPeriodEnd ?? last)));
    invoiceEnd.setUTCHours(23, 59, 59, 999);

    // 5. Calculate previous balance from unpaid active bills from PRIOR billing cycles
    const priorBills = existingActiveBills.length ? [] : await Bill.find({
      customerId,
      status: { $nin: ["SUPERSEDED", "CANCELLED"] },
      paymentStatus: { $in: ["pending", "partially_paid"] },
      isCarriedForward: false,
      billingPeriodEnd: { $lt: start },
    });
    const outstandingBills = priorBills.filter(b => b.finalTotal > b.amountPaid);
    const outstandingTotal = outstandingBills.reduce((sum, b) => sum + b.finalTotal - b.amountPaid, 0);
    const startOf = await invoicePeriods(target ? [target] : outstandingBills);
    const combinedStart = outstandingBills.reduce((earliest, b) => {
      const date = startOf(b);
      return date < earliest ? date : earliest;
    }, invoiceStart);
    const mode = body.previousBillMode;
    if (outstandingTotal > 0 && mode !== "combine" && mode !== "separate") {
      return NextResponse.json({
        requiresChoice: true, combinedStart, invoiceStart, invoiceEnd,
        currentCharges: unbilledConsumption,
        outstandingTotal,
        previousBills: outstandingBills.map(b => ({
          billNumber: b.billNumber, start: startOf(b), end: b.billingPeriodEnd,
          outstanding: b.finalTotal - b.amountPaid,
        })),
        error: preview ? undefined : "Choose whether to include the previous balance before generating.",
      }, { status: preview ? 200 : 409 });
    }
    const previousUnpaidBills = mode === "combine" ? outstandingBills : [];
    const periodStart = target && startOf(target) < invoiceStart ? startOf(target)
      : mode === "combine" ? combinedStart : invoiceStart;
    const previousBalance = mode === "combine" ? outstandingTotal : 0;

    // Calculate customer discounts and advance payment
    const customerFixedDiscount = existingActiveBills.length ? 0 : customer.fixedDiscount || 0;
    const explicitDisc = Number(discount || 0);
    const disc = explicitDisc + customerFixedDiscount;

    const subtotal = (target?.finalTotal ?? 0) + unbilledConsumption + previousBalance;
    const advances = await Payment.find({ customerId, paymentType: "ADVANCE", remainingAmount: { $gt: 0 } });
    const availableAdvance = advances.reduce((sum, p) => sum + p.remainingAmount, 0);
    const requested = Number(advancePayment || 0);
    if (requested > availableAdvance || requested < 0 || !Number.isFinite(requested)) {
      return NextResponse.json({ error: "Invalid advance amount. Available credit is ₹" + availableAdvance }, { status: 400 });
    }
    const advToApply = Math.min(requested || (target ? 0 : availableAdvance), Math.max(0, subtotal - disc));
    const finalTotal = Math.max(0, subtotal - disc - advToApply);
    const period = JSON.stringify([
      periodStart, invoiceEnd, target?._id, target?.updatedAt, finalTotal, disc, advToApply,
      mode, previousBalance, previousUnpaidBills.map(b => [b._id, b.updatedAt]),
      additions.map(r => r._id.toString()).sort(), totalMealDetails, totalExtraItemsDetails,
    ]);
    if (body.expectedPeriod && body.expectedPeriod !== period) {
      return NextResponse.json({ error: "The invoice or meals changed. Please preview again." }, { status: 409 });
    }
    if (preview) {
      return NextResponse.json({
        ...summary, preview: true, period, supplement, previousBillMode: mode, outstandingTotal,
        updateBillNumber: target?.billNumber, previousTotal: target?.finalTotal,
        invoiceStart: periodStart, invoiceEnd,
        mealDetails: totalMealDetails, extraItemsDetails: totalExtraItemsDetails,
        previousBalance, discount: disc, availableAdvanceCredit: availableAdvance,
        advancePayment: advToApply, amountPayable: finalTotal, finalTotal,
      });
    }

    // Standalone MongoDB rejects transactions on the first operation, not at startTransaction().
    const server = await mongoose.connection.getClient().db().admin().command({ hello: 1 });
    if (server.setName || server.msg === "isdbgrid") {
      session = await mongoose.startSession();
      session.startTransaction();
    }

    const now = new Date();
    const dateCode = automatedMonth ?? now.getFullYear() + String(now.getMonth() + 1).padStart(2, "0");
    const options = session ? { session } : undefined;
    let bill;
    if (target) {
      // Add to the stored invoice snapshot, retaining earlier prices and manual adjustments.
      const mealDetails = target.mealDetails.map(({ type, quantity, rate, amount }) => ({ type, quantity, rate, amount }));
      const extraItemsDetails = target.extraItemsDetails.map(({ name, quantity, rate, amount }) => ({ name, quantity, rate, amount }));
      for (const item of totalMealDetails) {
        const line = mealDetails.find(m => m.type === item.type);
        if (!line) mealDetails.push({ ...item });
        else {
          line.quantity += item.quantity;
          line.amount += item.amount;
          line.rate = Math.round(100 * line.amount / line.quantity) / 100;
        }
      }
      for (const item of totalExtraItemsDetails) {
        const line = extraItemsDetails.find(e => e.name === item.name && e.rate === item.rate);
        if (!line) extraItemsDetails.push({ ...item });
        else {
          line.quantity += item.quantity;
          line.amount += item.amount;
        }
      }
      const reason = "Added meals and extras for " + summary.unbilledDatesRange;
      const adjustmentAmount = finalTotal - target.originalTotal;
      bill = await Bill.findOneAndUpdate({
        _id: target._id, updatedAt: target.updatedAt, paymentStatus: "pending",
        amountPaid: 0, isCarriedForward: { $ne: true }, status: { $nin: ["SUPERSEDED", "CANCELLED"] },
      }, {
        $set: {
          mealDetails, extraItemsDetails, billingPeriodStart: invoiceStart, billingPeriodEnd: invoiceEnd,
          discount: target.discount + disc, advancePayment: target.advancePayment + advToApply,
          finalTotal, paymentStatus: finalTotal === 0 ? "paid" : "pending",
          adjustmentAmount, isAdjusted: true, adjustmentReason: reason,
          notes: [target.notes, automatedMonth ? "" : notes].filter(Boolean).join("\n"),
        },
        $push: { adjustmentHistory: {
          changedBy: automatedMonth ? "Monthly billing" : "Owner", changedAt: now, reason,
          originalAmount: target.finalTotal, adjustmentAmount: finalTotal - target.finalTotal, finalAmount: finalTotal,
          changes: [...totalMealDetails, ...totalExtraItemsDetails].map(item => ({
            itemName: "type" in item ? item.type : item.name,
            oldQty: 0, newQty: item.quantity, oldRate: 0, newRate: item.rate,
            oldAmount: 0, newAmount: item.amount,
          })),
        } },
      }, { ...options, returnDocument: "after", runValidators: true });
      if (!bill) {
        if (session) await session.abortTransaction();
        return NextResponse.json({ error: "Invoice changed. Please preview again." }, { status: 409 });
      }
    } else {
      const count = await Bill.countDocuments();
      bill = new Bill({
        customerId, billingPeriodStart: invoiceStart, billingPeriodEnd: invoiceEnd,
        mealDetails: totalMealDetails, extraItemsDetails: totalExtraItemsDetails,
        discount: disc, advancePayment: advToApply, previousBalance, finalTotal,
        originalTotal: finalTotal, paymentStatus: finalTotal === 0 ? "paid" : "pending",
        status: "ACTIVE", amountPaid: 0, isCarriedForward: false, notes,
      });
      for (let attempt = 1; ; attempt++) {
        bill.billNumber = "SSM-" + dateCode + "-" + String(count + attempt).padStart(4, "0");
        try {
          await bill.save(options);
          break;
        } catch (err) {
          if ((err as { code?: number }).code !== 11000 || attempt >= 5) throw err;
          if (session) {
            await session.abortTransaction();
            session.startTransaction();
          }
        }
      }
    }

    // Only retire the invoices that contributed an outstanding balance to this bill.
    if (previousUnpaidBills.length) {
      const result = await Bill.updateMany({
        customerId, isCarriedForward: false,
        $or: previousUnpaidBills.map(b => ({
          _id: b._id, updatedAt: b.updatedAt, paymentStatus: b.paymentStatus, amountPaid: b.amountPaid,
        })),
      }, { $set: { isCarriedForward: true, carriedForwardTo: bill._id } }, options);
      if (result.modifiedCount !== previousUnpaidBills.length) {
        if (session) await session.abortTransaction();
        else {
          await Bill.updateMany({ carriedForwardTo: bill._id }, {
            $set: { isCarriedForward: false }, $unset: { carriedForwardTo: 1 },
          });
          await Bill.deleteOne({ _id: bill._id });
        }
        return NextResponse.json({ error: "An earlier invoice changed. Please preview again." }, { status: 409 });
      }
    }

    const allMealIds = unbilledMeals.map((r) => r._id);
    if (allMealIds.length > 0) {
      await DailyMealRecord.updateMany(
        { _id: { $in: allMealIds } },
        { $set: { billingStatus: "BILLED", billId: bill._id } },
        options
      );
    }

    const allExtraIds = unbilledExtras.map((item) => item._id);
    if (allExtraIds.length > 0) {
      await DailyMealItem.updateMany(
        { _id: { $in: allExtraIds } },
        { $set: { billingStatus: "BILLED", billId: bill._id } },
        options
      );
    }


    // Perform FIFO credit allocation from active advance payments and sync customer advance balance
    if (advToApply > 0) {
      let creditNeeded = advToApply;
      const activeAdvances = await Payment.find(
        {
          customerId,
          paymentType: "ADVANCE",
          remainingAmount: { $gt: 0 },
        },
        null,
        options
      ).sort({ paymentDate: 1 });

      for (const adv of activeAdvances) {
        if (creditNeeded <= 0) break;
        const toAllocate = Math.min(adv.remainingAmount, creditNeeded);
        adv.remainingAmount -= toAllocate;
        const allocation = adv.allocations.find(entry => entry.billId.equals(bill._id));
        if (allocation) allocation.amountApplied += toAllocate;
        else adv.allocations.push({
          billId: bill._id,
          amountApplied: toAllocate,
          appliedAt: new Date(),
        });
        await adv.save(options);
        creditNeeded -= toAllocate;
      }
    }

    // Authoritative sync of customer's available advance credit
    await syncCustomerAdvanceBalance(customerId, session ?? undefined);

    // Commit Transaction
    if (session) {
      await session.commitTransaction();
    }

    // Deliver in-app notification to customer
    try {
      await Notification.create({
        customerId,
        title: target ? "Bill Updated" : "New Bill Generated",
        message: `Invoice #${bill.billNumber} has been ${target ? "updated" : "generated"}. Total amount payable: ₹${finalTotal}.`,
        type: "bill_generated",
        link: `/customer/bills/${bill._id}`,
      });
    } catch (notifErr) {
      console.error("Failed to create customer notification:", notifErr);
    }

    const populated = await Bill.findById(bill._id).populate("customerId", "name mobile address");
    return NextResponse.json({ ...populated?.toObject(), billingPeriodStart: periodStart }, { status: target ? 200 : 201 });
  } catch (error) {
    if (session?.inTransaction()) {
      await session.abortTransaction();
    }
    console.error("Generate Bill API Error:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Internal Server Error" }, { status: 500 });
  } finally {
    if (locked) await locks.deleteOne({ token });
    if (session) {
      await session.endSession();
    }
  }
}

