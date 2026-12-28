interface InvoiceAmounts {
  mealDetails: { amount: number }[];
  extraItemsDetails: { amount: number }[];
  previousBalance: number;
  discount: number;
  advancePayment: number;
  amountPaid: number;
  finalTotal: number;
}

export function InvoiceTotals({ bill }: { bill: InvoiceAmounts }) {
  const current = [...bill.mealDetails, ...bill.extraItemsDetails].reduce((sum, item) => sum + item.amount, 0);
  const outstanding = Math.max(0, bill.finalTotal - bill.amountPaid);
  const money = (value: number) => "₹" + value.toLocaleString("en-IN", { maximumFractionDigits: 2 });

  return (
    <dl className="md:col-span-6 ml-auto w-full max-w-sm space-y-3 rounded-2xl border border-border bg-card p-4 text-xs font-semibold md:text-sm">
      <div className="flex justify-between gap-3">
        <dt>Current meals and extras</dt><dd>{money(current)}</dd>
      </div>
      <div className="flex justify-between gap-3 text-muted-foreground">
        <dt>Previous balance</dt><dd>{bill.previousBalance > 0 && "+ "}{money(bill.previousBalance)}</dd>
      </div>
      {bill.discount > 0 && (
        <div className="flex justify-between gap-3 text-emerald-600">
          <dt>Discount</dt><dd>&minus; {money(bill.discount)}</dd>
        </div>
      )}
      <div className="flex justify-between gap-3 text-emerald-600">
        <dt>Advance applied</dt><dd>{bill.advancePayment > 0 && <>&minus; </>}{money(bill.advancePayment)}</dd>
      </div>
      <div className="flex justify-between gap-3 border-t border-dashed border-border pt-3 text-base font-bold">
        <dt>Invoice total</dt><dd>{money(bill.finalTotal)}</dd>
      </div>
      <div className="flex justify-between gap-3 text-muted-foreground">
        <dt>Paid</dt><dd>{money(bill.amountPaid)}</dd>
      </div>
      <div className={outstanding ? "flex justify-between text-rose-600" : "flex justify-between text-emerald-600"}>
        <dt>Amount due</dt><dd>{money(outstanding)}</dd>
      </div>
    </dl>
  );
}
