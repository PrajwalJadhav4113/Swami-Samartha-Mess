"use client";

import { useRef, useState } from "react";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { defaultThrough, indiaToday, monthEnd } from "@/lib/excel-period";

export function CustomerExcelButton({ customerId }: { customerId?: string }) {
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [oneMonth, setOneMonth] = useState(false);
  const [month, setMonth] = useState("");
  const [through, setThrough] = useState("");
  const { error, success } = useToast();

  function open() {
    const today = indiaToday();
    setMonth(today.slice(0, 7));
    setThrough(today);
    setOneMonth(false);
    dialog.current?.showModal();
  }

  async function download() {
    dialog.current?.close();
    setBusy(true);
    try {
      const query = new URLSearchParams({ through });
      if (oneMonth) query.set("month", month);
      if (customerId !== undefined) query.set("customerId", customerId);
      const response = await fetch(`/api/owner/backup/excel?${query}`, { cache: "no-store" });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || "Could not download records. Please try again.");
      }
      const file = await response.blob();
      if (!file.size || !file.type.includes("spreadsheetml.sheet")) {
        throw new Error("Could not open the Excel file. Please try again.");
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1]
        ?? "mess-records.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      success("Keep this file private. It contains customer details.", "Excel download started");
    } catch (err) {
      error(err instanceof Error ? err.message : "Could not download records. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={busy}
        aria-busy={busy}
        aria-haspopup="dialog"
        onClick={open}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-leaf/25 bg-leaf/5 px-3 py-2 text-sm font-bold text-leaf hover:bg-leaf/10 disabled:opacity-70"
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4" />}
        {busy ? "Preparing Excel…" : "Download Excel"}
      </button>
      <dialog
        ref={dialog}
        aria-label="Download meal records"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-card text-foreground shadow-lg backdrop:bg-black/50"
      >
        <form className="space-y-4 p-5" onSubmit={e => { e.preventDefault(); download(); }}>
          <div>
            <h3 className="text-lg font-bold">{customerId ? "Customer meals" : "All customers’ meals"}</h3>
            <p className="text-sm text-muted-foreground">Daily lunch and dinner details with monthly totals.</p>
          </div>
          <fieldset className="flex rounded-xl bg-muted p-1">
            <legend className="sr-only">Choose a period</legend>
            {[false, true].map(single => (
              <button
                key={String(single)}
                type="button"
                aria-pressed={oneMonth === single}
                className="min-h-11 flex-1 rounded-lg text-sm font-bold aria-pressed:bg-card aria-pressed:text-leaf aria-pressed:shadow-sm"
                onClick={() => {
                  setOneMonth(single);
                  setThrough(defaultThrough(single ? month : ""));
                }}
              >
                {single ? "One month" : "All months"}
              </button>
            ))}
          </fieldset>
          {oneMonth && (
            <label className="grid gap-1 text-sm font-semibold">
              Month
              <input
                type="month" required value={month} placeholder="YYYY-MM"
                onChange={e => {
                  setMonth(e.target.value);
                  setThrough(defaultThrough(e.target.value));
                }}
                className="min-h-11 w-full rounded-xl border border-input bg-background px-3"
              />
            </label>
          )}
          <label className="grid gap-1 text-sm font-semibold">
            Include meals up to
            <input
              type="date" required value={through}
              min={oneMonth && month ? `${month}-01` : undefined}
              max={oneMonth ? monthEnd(month) : undefined}
              onChange={e => setThrough(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-input bg-background px-3"
            />
          </label>
          <div className="flex gap-3">
            <button type="button" className="min-h-11 rounded-xl border border-border px-4 text-sm font-bold" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <button type="submit" className="min-h-11 flex-1 rounded-xl bg-primary px-3 text-sm font-bold text-primary-foreground">
              Download Excel
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
