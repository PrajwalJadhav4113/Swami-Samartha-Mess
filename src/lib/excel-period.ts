export function indiaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

// Meal dates in MongoDB are Indian calendar labels stored at UTC midnight.
export function monthEnd(month: string) {
  if (!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)) return "";
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
}

export function defaultThrough(month: string, today = indiaToday()) {
  return !month || month === today.slice(0, 7) ? today : monthEnd(month);
}

export function excelPeriod(params: URLSearchParams) {
  if (params.getAll("month").length > 1 || params.getAll("through").length > 1) return null;
  const month = params.get("month");
  if (month !== null && !monthEnd(month)) return null;
  const through = params.get("through") ?? defaultThrough(month ?? "");
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(through) || (month && through.slice(0, 7) !== month)) return null;
  const end = new Date(`${through}T23:59:59.999Z`);
  if (isNaN(+end) || end.toISOString().slice(0, 10) !== through) return null;
  return {
    month, through, end,
    start: month ? new Date(`${month}-01T00:00:00Z`) : null,
  };
}
