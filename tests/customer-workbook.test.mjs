import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { buffer } from "node:stream/consumers";
import test from "node:test";
import ExcelJS from "exceljs";
import { writeCustomerWorkbook } from "../src/lib/customer-workbook.ts";
import { defaultThrough, excelPeriod } from "../src/lib/excel-period.ts";

async function* rows(data = []) {
  yield* data;
}

async function exportAndOpen(records) {
  const stream = new PassThrough();
  const bytes = buffer(stream);
  await writeCustomerWorkbook(stream, { month: null, through: "2028-02-29", ...records });
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await bytes);
  return book;
}

test("full histories, duplicate names, literal text and saved prices survive a round trip", async () => {
  const date = new Date("2028-02-29T00:00:00Z");
  const customer = {
    _id: "a", name: "अमित", mobile: "0123456789", status: "inactive", joiningDate: date,
    passwordHash: "excluded-password", photo: "excluded-photo", notes: "excluded-notes",
    username: "excluded-user", address: "excluded-address",
  };
  const meal = {
    customerId: "a", date, morningMeal: "half", morningPrice: 45, nightMeal: "full",
    nightPrice: 90, billId: "excluded-bill-id", notes: "=1+1",
  };
  const extra = { customerId: "b", date, name: "पोळी", quantity: 3, price: 7.5, menuItemId: "menu" };
  const book = await exportAndOpen({
    customers: [customer, { ...customer, _id: "b", mobile: "9876543210" }],
    meals: rows([...Array.from({ length: 61 }, (_, i) => ({
      ...meal, date: new Date(+date - (60 - i) * 86400000), _id: i,
    })), {
      ...meal, _id: 62, customerId: "deleted",
    }]),
    extras: rows(Array.from({ length: 101 }, (_, i) => ({ ...extra, _id: i }))),
    holidays: [{ startDate: date, endDate: date, reason: "Closed" }],
  });
  const [meals, extras, holidays, summary] = book.worksheets;
  assert.equal(summary.getCell("B2").value, customer.mobile);
  assert.equal(meals.getCell("L2").value, "=1+1");
  assert.doesNotMatch(JSON.stringify(book.worksheets.map(s => s.getSheetValues())), /excluded-/);
  assert.equal(meals.rowCount, 63);
  assert.equal(meals.getCell("A2").value, customer.name);
  assert.equal(meals.getCell("B2").value, customer.mobile);
  assert.deepEqual(meals.getCell("C62").value, date);
  assert.equal(meals.getCell("I2").value, 45);
  assert.equal(meals.getCell("K2").value, "Billed");
  assert.equal(meals.getCell("A63").value, "Missing profile 1");
  assert.equal(extras.rowCount, 102);
  assert.equal(extras.getCell("B102").value, "9876543210");
  assert.equal(extras.getCell("G102").value, 22.5);
  assert.equal(extras.getCell("H102").value, "Unbilled");
  assert.equal(holidays.getCell("A2").value, "Mess closed");
  for (const sheet of book.worksheets) {
    assert.equal(sheet.views[0].state, "frozen");
    assert.equal(sheet.autoFilter, `A1:${sheet.lastColumn.letter}${sheet.rowCount}`);
  }
});

test("monthly counts restart for each customer and respect holidays and the cutoff", async () => {
  const entry = (customerId, day, lunch = "full", dinner = "half") => ({
    customerId, date: new Date(day), morningMeal: lunch, nightMeal: dinner,
  });
  const book = await exportAndOpen({
    through: "2028-02-04",
    customers: [{ _id: "a", name: "A", mobile: "01" }, { _id: "b", name: "B", mobile: "02" }],
    meals: rows([
      entry("a", "2028-01-31"), entry("a", "2028-02-01", "none"), entry("a", "2028-02-02"),
      entry("a", "2028-02-03"), entry("a", "2028-02-04"), entry("b", "2028-02-02"),
    ]),
    extras: rows(),
    holidays: [
      { customerId: "a", startDate: new Date("2028-02-02"), endDate: new Date("2028-02-02") },
      { startDate: new Date("2028-02-03"), endDate: new Date("2028-02-03") },
    ],
  });
  const meals = book.getWorksheet("Daily meals");
  const totals = book.getWorksheet("Monthly totals");
  assert.deepEqual(meals.getColumn("F").values.slice(2), [2, 1, 0, 0, 2, 2]);
  assert.deepEqual(meals.getColumn("G").values.slice(2), [2, 1, 1, 1, 3, 2]);
  assert.deepEqual(totals.getRow(2).values.slice(3), [
    new Date("2028-01-01"), 2, 1, 1, 1, 1, new Date("2028-01-31"),
  ]);
  assert.deepEqual(totals.getRow(3).values.slice(3), [
    new Date("2028-02-01"), 3, 1, 2, 1, 2, new Date("2028-02-04"),
  ]);
  assert.equal(totals.getCell("D4").value, 2);
});

test("month selection defaults to the last day or today and rejects invalid ranges", () => {
  const period = query => excelPeriod(new URLSearchParams(query));
  assert.equal(defaultThrough("2028-02", "2028-03-10"), "2028-02-29");
  assert.equal(defaultThrough("2028-03", "2028-03-10"), "2028-03-10");
  const feb = period("month=2028-02&through=2028-02-14");
  assert.equal(feb.start.toISOString(), "2028-02-01T00:00:00.000Z");
  assert.equal(feb.end.toISOString(), "2028-02-14T23:59:59.999Z");
  assert.equal(period("through=2028-02-29").start, null);
  for (const query of ["month=", "month=2027-13", "month=2027-02&through=2027-03-01",
    "through=2027-02-29", "through=2027-12-01&through=2027-12-31"]) {
    assert.equal(period(query), null);
  }
});

test("a customer with no meals still appears with a zero monthly total", async () => {
  const book = await exportAndOpen({
    month: "2028-02", customers: [{ _id: "a", name: "A", mobile: "000" }],
    meals: rows(), extras: rows(), holidays: [],
  });
  const totals = book.getWorksheet("Monthly totals");
  assert.deepEqual(totals.getCell("C2").value, new Date("2028-02-01"));
  assert.equal(totals.getCell("D2").value, 0);
});

test("empty records still produce a usable workbook", async () => {
  const book = await exportAndOpen({ customers: [], meals: rows(), extras: rows(), holidays: [] });
  assert.deepEqual(book.worksheets.map(s => s.rowCount), [1, 1, 1, 1]);
});
