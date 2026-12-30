import ExcelJS from "exceljs";
import type { Writable } from "node:stream";
import type { ICustomer } from "@/models/Customer";
import type { IDailyMealRecord } from "@/models/DailyMealRecord";
import type { IDailyMealItem } from "@/models/DailyMealItem";
import type { IHoliday } from "@/models/Holiday";

type CustomerRow = Pick<ICustomer, "_id" | "name" | "mobile">;
type MealRow = Pick<IDailyMealRecord, "customerId" | "date" | "morningMeal" |
  "morningPrice" | "nightMeal" | "nightPrice" | "billingStatus" | "billId" | "notes">;
type ExtraRow = Pick<IDailyMealItem, "customerId" | "date" | "name" | "price" |
  "quantity" | "billingStatus" | "billId" | "notes">;
type HolidayRow = Pick<IHoliday, "customerId" | "startDate" | "endDate" | "reason">;

interface Records {
  customers: CustomerRow[];
  meals: AsyncIterable<MealRow>;
  extras: AsyncIterable<ExtraRow>;
  holidays: HolidayRow[];
  month: string | null;
  through: string;
}

type Column = [header: string, width: number, format?: string];
const dateFormat = "dd mmm yyyy";
const rupees = '"₹"#,##0.00';
const contact: Column[] = [["Customer", 26], ["Mobile", 17]];
const billing: Column[] = [["Billing", 15], ["Notes", 34]];

// Commit each row so long histories don't have to fit in a single in-memory sheet.
function table(book: ExcelJS.stream.xlsx.WorkbookWriter, title: string, columns: Column[]) {
  let part = 0;
  let count = 1;
  function start() {
    part++;
    count = 1;
    const sheet = book.addWorksheet(part === 1 ? title : `${title} ${part}`, {
      views: [{ state: "frozen", xSplit: 1, ySplit: 1 }],
    });
    sheet.columns = columns.map(([header, width, numFmt]) => ({
      header, width, style: numFmt ? { numFmt } : {},
    }));
    const header = sheet.getRow(1);
    header.height = 26;
    header.eachCell(cell => {
      cell.style = {
        font: { bold: true, color: { argb: "FFFFFFFF" } },
        fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D5541" } },
        alignment: { vertical: "middle" },
      };
    });
    header.commit();
    return sheet;
  }
  let sheet = start();
  function finish() {
    sheet.autoFilter = { from: "A1", to: { row: count, column: columns.length } };
    sheet.commit();
  }
  return {
    add(values: (string | number | Date | undefined | null)[]) {
      if (count === 1_048_576) {
        finish();
        sheet = start();
      }
      const row = sheet.addRow(values);
      row.height = 19;
      row.commit();
      count++;
    },
    finish,
  };
}

function billingStatus(record: MealRow | ExtraRow) {
  return record.billId || record.billingStatus === "BILLED" ? "Billed" : "Unbilled";
}

function emptyTotals() {
  return { lunch: 0, dinner: 0, full: 0, half: 0 };
}

function holidayLookup(holidays: HolidayRow[]) {
  const ranges = new Map<string, [string, string][]>();
  for (const holiday of holidays) {
    const id = holiday.customerId?.toString() ?? "all";
    const list = ranges.get(id) ?? [];
    list.push([holiday.startDate.toISOString().slice(0, 10), holiday.endDate.toISOString().slice(0, 10)]);
    ranges.set(id, list);
  }
  return (id: string, day: string) => [id, "all"].some(key =>
    ranges.get(key)?.some(([from, to]) => day >= from && day <= to)
  );
}

export async function writeCustomerWorkbook(output: Writable, records: Records) {
  const book = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: output, useStyles: true });
  const contacts = new Map<string, string[]>();
  for (const c of records.customers) {
    contacts.set(String(c._id), [c.name, String(c.mobile)]);
  }
  let missing = 0;
  function lookup(id: string) {
    if (!contacts.has(id)) contacts.set(id, [`Missing profile ${++missing}`, ""]);
    return contacts.get(id)!;
  }

  const onHoliday = holidayLookup(records.holidays);
  const monthly = new Map<string, Map<string, ReturnType<typeof emptyTotals>>>();
  function totalsFor(id: string, month: string) {
    if (!monthly.has(id)) monthly.set(id, new Map());
    const months = monthly.get(id)!;
    if (!months.has(month)) months.set(month, emptyTotals());
    return months.get(month)!;
  }

  // The query delivers each customer's entries oldest first. Count each served
  // portion once, including half tiffins, using the same holiday rule as billing.
  const meals = table(book, "Daily meals", [
    ...contact, ["Date", 18, dateFormat], ["Lunch", 13], ["Dinner", 13],
    ["Meals today", 17], ["Month to date", 20], ["Holiday", 14],
    ["Lunch rate", 17, rupees], ["Dinner rate", 17, rupees], ...billing,
  ]);
  for await (const meal of records.meals) {
    if (output.destroyed) return;
    const id = String(meal.customerId);
    const day = meal.date.toISOString().slice(0, 10);
    const totals = totalsFor(id, day.slice(0, 7));
    const holiday = onHoliday(id, day);
    let today = 0;
    if (!holiday) {
      for (const shift of ["lunch", "dinner"] as const) {
        const size = shift === "lunch" ? meal.morningMeal : meal.nightMeal;
        if (size === "half" || size === "full") {
          totals[shift]++;
          totals[size]++;
          today++;
        }
      }
    }
    meals.add([
      ...lookup(id), meal.date, meal.morningMeal, meal.nightMeal, today, totals.lunch + totals.dinner,
      holiday ? "Yes" : "No", meal.morningPrice, meal.nightPrice, billingStatus(meal), meal.notes,
    ]);
  }
  meals.finish();

  const extras = table(book, "Extra items", [
    ...contact, ["Date", 18, dateFormat], ["Item", 26], ["Quantity", 14],
    ["Unit price", 16, rupees], ["Amount", 16, rupees], ...billing,
  ]);
  for await (const item of records.extras) {
    if (output.destroyed) return;
    const id = String(item.customerId);
    totalsFor(id, item.date.toISOString().slice(0, 7));
    extras.add([
      ...lookup(id), item.date, item.name, item.quantity, item.price,
      item.quantity * item.price, billingStatus(item), item.notes,
    ]);
  }
  extras.finish();

  const holidays = table(book, "Holidays", [
    ...contact, ["From", 18, dateFormat], ["Through", 18, dateFormat], ["Reason", 36],
  ]);
  for (const holiday of records.holidays) {
    if (output.destroyed) return;
    const details = holiday.customerId ? lookup(String(holiday.customerId)) : ["Mess closed", ""];
    holidays.add([...details, holiday.startDate, holiday.endDate, holiday.reason]);
  }
  holidays.finish();

  const summary = table(book, "Monthly totals", [
    ...contact, ["Month", 20, "mmmm yyyy"], ["Total meals", 17],
    ["Lunches", 15], ["Dinners", 15], ["Full", 13], ["Half", 13],
    ["Counted through", 22, dateFormat],
  ]);
  for (const [id, details] of contacts) {
    const months = monthly.get(id) ?? new Map([[records.month ?? "", emptyTotals()]]);
    for (const [month, totals] of [...months].sort(([a], [b]) => a.localeCompare(b))) {
      const first = month ? new Date(`${month}-01T00:00:00Z`) : null;
      const through = first && month < records.through.slice(0, 7)
        ? new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0))
        : new Date(records.through);
      summary.add([
        ...details, first, totals.lunch + totals.dinner,
        totals.lunch, totals.dinner, totals.full, totals.half, through,
      ]);
    }
  }
  summary.finish();
  await book.commit();
}
