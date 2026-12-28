import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { generateBill } from "@/lib/generate-bill";

// Run with a TypeScript runner supporting tsconfig paths and a local mongod.
async function testIncrementalBilling() {
  const dbName = "tiffin_test_" + randomUUID().replaceAll("-", "");
  await mongoose.connect("mongodb://127.0.0.1:27017/" + dbName, { serverSelectionTimeoutMS: 5000 });
  const db = mongoose.connection.getClient().db();
  assert.equal(db.databaseName, dbName);
  try {
    const customerId = new mongoose.Types.ObjectId();
    const bills = db.collection("bills");
    const meals = db.collection("dailymealrecords");
    const payments = db.collection("payments");
    const date = (day: number) => new Date(Date.UTC(2026, 0, day));
    const addMeals = (days: number[]) => meals.insertMany(days.map(day => ({
      customerId, date: date(day), morningMeal: "full", morningPrice: 80,
      nightMeal: "none", nightPrice: 0,
    })));
    const run = (last: number, preview = false) => generateBill({
      customerId: customerId.toString(), startDate: "2026-01-01",
      endDate: date(last).toISOString().slice(0, 10), preview,
    });

    await db.collection("customers").insertOne({ _id: customerId, name: "Test", username: "test" });
    await addMeals([1, 15, 25]);
    const first = await run(25);
    assert.equal(first.status, 201);
    const billId = new mongoose.Types.ObjectId((await first.json())._id);
    await bills.updateOne({ _id: billId }, { $set: { amountPaid: 240, paymentStatus: "paid" } });
    await payments.insertOne({ billId, customerId, paymentType: "BILL_PAYMENT", amount: 240 });
    const paid = await bills.findOne({ _id: billId });

    await addMeals([26, 29, 30]);
    const preview = await (await run(31, true)).json();
    assert.equal(preview.alreadyBilled, 240);
    assert.equal(preview.unbilledConsumption, 240);
    assert.equal(preview.mealDetails[0].quantity, 3);
    assert.equal((await run(25)).status, 409);

    const responses = await Promise.all([run(31), run(31)]);
    assert.deepEqual(responses.map(r => r.status).sort(), [201, 409]);
    const second = await responses.find(r => r.status === 201)!.json();
    assert.equal(second.billingPeriodStart, date(26).toISOString());
    assert.equal(second.billingPeriodEnd, "2026-01-31T23:59:59.999Z");
    assert.equal(second.finalTotal, 240);
    assert.equal(second.amountPaid, 0);
    assert.equal((await run(31)).status, 409);
    assert.equal((await (await run(31, true)).json()).alreadyBilledResult, true);
    assert.equal(await bills.countDocuments(), 2);
    assert.deepEqual(await bills.findOne({ _id: billId }), paid);
    assert.equal(await payments.countDocuments({ billId }), 1);
    assert.equal(await meals.countDocuments({ billId }), 3);
    // A full-month invoice may have a new record inside its existing dates.
    for (const status of ["pending", "paid", "partially_paid"]) {
      const id = new mongoose.Types.ObjectId();
      await db.collection("customers").insertOne({ _id: id, name: status, username: status, fixedDiscount: 10 });
      const params = { customerId: id.toString(), startDate: "2026-12-01", endDate: "2026-12-31" };
      const meal = { customerId: id, morningMeal: "full", morningPrice: 80, nightMeal: "none", nightPrice: 0 };
      await meals.insertOne({ ...meal, date: new Date("2026-12-30") });
      const invoice = await (await generateBill(params)).json();
      assert.equal(invoice.finalTotal, 70);
      const originalId = new mongoose.Types.ObjectId(invoice._id);
      if (status !== "pending") {
        const amountPaid = status === "paid" ? 70 : 20;
        await bills.updateOne({ _id: originalId }, { $set: { paymentStatus: status, amountPaid } });
        await payments.insertOne({ customerId: id, billId: originalId, amount: amountPaid, paymentType: "BILL_PAYMENT" });
      }
      const before = await bills.findOne({ _id: originalId });
      const day = new Date("2026-12-31");
      await meals.insertOne({ ...meal, date: day, nightMeal: "half", nightPrice: 50 });
      await db.collection("dailymealitems").insertOne({ customerId: id, date: day, name: "Extra", quantity: 1, price: 50 });
      const check = await (await generateBill({ ...params, preview: true })).json();
      assert.equal(check.unbilledConsumption, 180);
      assert.deepEqual(await bills.findOne({ _id: originalId }), before);
      const result = await generateBill({ ...params, expectedPeriod: check.period });
      const saved = await result.json();
      if (status === "pending") {
        assert.equal(check.previousTotal, 70);
        assert.equal(check.finalTotal, 250);
        assert.equal(result.status, 200, saved.error);
        assert.equal(saved._id, invoice._id);
        assert.equal(saved.billNumber, invoice.billNumber);
        assert.equal(saved.finalTotal, 250);
        assert.equal(saved.mealDetails[0].quantity, 2);
        assert.equal(saved.adjustmentHistory.length, 1);
        assert.equal(await bills.countDocuments({ customerId: id }), 1);
      } else {
        assert.equal(result.status, 201, saved.error);
        assert.equal(saved.finalTotal, 180);
        assert.equal(saved.mealDetails[0].quantity, 1);
        assert.equal(saved.billingPeriodStart, day.toISOString());
        assert.deepEqual(await bills.findOne({ _id: originalId }), before);
        assert.equal(await payments.countDocuments({ billId: originalId }), 1);
      }
      assert.equal((await generateBill(params)).status, 409);
      console.log(status, "late charges passed");
    }
    for (const previousBillMode of ["combine", "separate"] as const) {
      const id = new mongoose.Types.ObjectId();
      await db.collection("customers").insertOne({ _id: id, name: previousBillMode, username: previousBillMode });
      const meal = { customerId: id, morningMeal: "full", nightMeal: "none", nightPrice: 0 };
      await meals.insertMany([
        { ...meal, morningPrice: 1560, date: new Date("2026-12-15") },
        { ...meal, morningPrice: 290, date: new Date("2027-01-03") },
      ]);
      const previous = await (await generateBill({
        customerId: id.toString(), startDate: "2026-12-01", endDate: "2026-12-31",
      })).json();
      const previousId = new mongoose.Types.ObjectId(previous._id);
      await bills.updateOne({ _id: previousId }, { $set: { paymentStatus: "partially_paid", amountPaid: 100 } });
      await payments.insertOne({
        customerId: id, paymentType: "ADVANCE", paymentMode: "cash",
        amount: 50, remainingAmount: 50, allocations: [], paymentDate: date(1),
      });
      const jan = { customerId: id.toString(), startDate: "2027-01-01", endDate: "2027-01-31" };
      const choice = await (await generateBill({ ...jan, preview: true })).json();
      assert.equal(choice.requiresChoice, true);
      assert.equal(choice.outstandingTotal, 1460);
      assert.equal(choice.currentCharges, 290);
      assert.equal(choice.combinedStart.slice(0, 10), "2026-12-01");
      assert.equal(choice.invoiceStart.slice(0, 10), "2027-01-01");
      assert.equal((await generateBill(jan)).status, 409);
      const review = await (await generateBill({ ...jan, previousBillMode, preview: true })).json();
      const combine = previousBillMode === "combine";
      assert.equal(review.invoiceStart.slice(0, 10), combine ? "2026-12-01" : "2027-01-01");
      assert.equal(review.invoiceEnd.slice(0, 10), "2027-01-31");
      assert.equal(review.advancePayment, 50);
      assert.equal(review.finalTotal, combine ? 1700 : 240);
      assert.equal((await bills.findOne({ _id: previousId }))?.isCarriedForward, false);
      const result = await generateBill({ ...jan, previousBillMode, expectedPeriod: review.period });
      const invoice = await result.json();
      assert.equal(result.status, 201, invoice.error);
      assert.equal(invoice.billingPeriodStart, review.invoiceStart);
      assert.equal(invoice.billingPeriodEnd, review.invoiceEnd);
      assert.equal(invoice.previousBalance, combine ? 1460 : 0);
      assert.equal(invoice.finalTotal, review.finalTotal);
      const original = await bills.findOne({ _id: previousId });
      assert.equal(original?.isCarriedForward, combine);
      assert.equal(original?.amountPaid, 100);
      if (combine) assert.equal(original?.carriedForwardTo.toString(), invoice._id);
      const payable = await bills.find({ customerId: id, isCarriedForward: false }).toArray();
      assert.equal(payable.length, combine ? 1 : 2);
      assert.equal(payable.reduce((sum, b) => sum + b.finalTotal - b.amountPaid, 0), 1700);
      console.log(previousBillMode, "previous balance and advance passed");
    }
    console.log("Incremental billing checks passed");
  } finally {
    await db.dropDatabase();
  }
}

testIncrementalBilling().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
