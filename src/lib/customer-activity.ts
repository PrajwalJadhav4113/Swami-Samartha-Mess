import type { IDailyMealRecord } from "@/models/DailyMealRecord";
import type { IPayment } from "@/models/Payment";

export interface MonthlyActivity {
  month: string;
  full: number;
  half: number;
  payments: number;
  advances: number;
}

// Meal dates are stored at UTC midnight. Payment timestamps may be any time of day.
const istOffset = 330 * 60 * 1000;

export function activityPeriod(now: Date) {
  const local = new Date(now.getTime() + istOffset);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  const today = new Date(Date.UTC(year, month, local.getUTCDate()));
  const months = Array.from({ length: 6 }, (_, i) =>
    new Date(Date.UTC(year, month - 5 + i, 1)).toISOString().slice(0, 7)
  );
  const start = new Date(months[0] + "-01T00:00:00Z");
  return {
    today,
    months,
    mealDates: { $gte: start, $lte: today },
    paymentDates: { $gte: new Date(start.getTime() - istOffset), $lte: now },
  };
}

export function summarizeActivity(
  months: string[],
  meals: Pick<IDailyMealRecord, "date" | "morningMeal" | "nightMeal">[],
  payments: Pick<IPayment, "paymentDate" | "amount" | "paymentType">[],
): MonthlyActivity[] {
  const rows = months.map(month => ({ month, full: 0, half: 0, payments: 0, advances: 0 }));
  const byMonth = new Map(rows.map(row => [row.month, row]));
  for (const meal of meals) {
    const row = byMonth.get(meal.date.toISOString().slice(0, 7));
    if (!row) continue;
    for (const portion of [meal.morningMeal, meal.nightMeal]) {
      if (portion === "full" || portion === "half") row[portion]++;
    }
  }
  for (const payment of payments) {
    const local = new Date(payment.paymentDate.getTime() + istOffset);
    const row = byMonth.get(local.toISOString().slice(0, 7));
    if (!row) continue;
    const key = payment.paymentType === "ADVANCE" ? "advances" : "payments";
    row[key] = Math.round((row[key] + payment.amount) * 100) / 100;
  }
  return rows;
}
