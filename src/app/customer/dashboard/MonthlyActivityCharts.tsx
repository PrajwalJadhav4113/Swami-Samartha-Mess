import { useState } from "react";
import { IndianRupee, Utensils } from "lucide-react";
import type { MonthlyActivity } from "@/lib/customer-activity";

const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const monthLabel = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });

export default function MonthlyActivityCharts({ months }: { months: MonthlyActivity[] }) {
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const selected = months.find(row => row.month === selectedMonth) ?? months[months.length - 1];
  if (!selected) return null;

  const labels = months.map(({ month }) => monthLabel.format(new Date(month + "-01T00:00:00Z")));
  const charts = [
    {
      title: "Monthly tiffins",
      icon: <Utensils className="h-4 w-4 text-primary" />,
      value: (row: MonthlyActivity) => row.full + row.half,
      format: String,
      detail: `${selected.full} full · ${selected.half} half`,
      bar: "bg-primary",
      empty: "No tiffins recorded in the last six months.",
    },
    {
      title: "Monthly payments",
      icon: <IndianRupee className="h-4 w-4 text-emerald-500" />,
      value: (row: MonthlyActivity) => row.payments + row.advances,
      format: rupees.format,
      detail: `${rupees.format(selected.payments)} bills · ${rupees.format(selected.advances)} advances`,
      bar: "bg-emerald-500",
      empty: "No payments recorded in the last six months.",
    },
  ];

  return (
    <section aria-label="Monthly activity" className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {charts.map(chart => {
        const max = Math.max(...months.map(chart.value));
        return (
          <div key={chart.title} className="min-w-0 bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-bold text-sm">
                {chart.icon}
                {chart.title}
              </h3>
              <span className="text-xs font-semibold text-muted-foreground">
                {labels[months.indexOf(selected)]} {selected.month.slice(0, 4)}
              </span>
            </div>
            <div aria-live="polite" className="flex flex-wrap items-baseline gap-x-3 mt-3">
              <span className="text-2xl font-bold tabular-nums">{chart.format(chart.value(selected))}</span>
              <span className="text-xs text-muted-foreground">{chart.detail}</span>
            </div>
            {max === 0 ? (
              <p className="flex items-center justify-center text-center h-40 mt-4 text-xs text-muted-foreground">
                {chart.empty}
              </p>
            ) : (
              <div role="group" aria-label={chart.title} className="flex h-40 mt-4">
                {months.map((row, i) => {
                  const value = chart.value(row);
                  const active = row === selected;
                  const label = `${labels[i]} ${row.month.slice(0, 4)}`;
                  return (
                    <button
                      type="button"
                      key={row.month}
                      aria-label={`${label}, ${chart.format(value)}`}
                      aria-pressed={active}
                      onClick={() => setSelectedMonth(row.month)}
                      className="group flex flex-col flex-1 min-w-0 items-center justify-end rounded-lg cursor-pointer hover:bg-muted/50 focus-visible:outline-primary"
                    >
                      <span className="text-[10px] sm:text-xs font-semibold tabular-nums mb-1">
                        {value >= 1000 ? compact.format(value) : value}
                      </span>
                      <span
                        className={`w-1/2 max-w-9 rounded-t-md transition-opacity ${chart.bar} ${active ? "opacity-100" : "opacity-45 group-hover:opacity-80"}`}
                        style={{ height: `${(value / max) * 65}%` }}
                      />
                      <span className={`w-full pt-2 border-t border-border text-xs ${active ? "font-bold" : "text-muted-foreground"}`}>
                        {labels[i]}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
