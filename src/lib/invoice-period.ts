import Bill, { type IBill } from "@/models/Bill";

type Invoice = Pick<IBill, "_id" | "customerId" | "billingPeriodStart" | "previousBalance" | "createdAt">;

// The saved period scopes new meal charges. The displayed period also covers
// balances transferred from earlier invoices, including multi-month chains.
export async function invoicePeriods(bills: Invoice[]) {
  const customers = bills.filter(b => b.previousBalance > 0 && b.customerId)
    .map(b => b.customerId._id);
  const sources = customers.length ? await Bill.find({
    customerId: { $in: customers },
    isCarriedForward: true,
    status: { $nin: ["SUPERSEDED", "CANCELLED"] },
  }).select("customerId billingPeriodStart billingPeriodEnd previousBalance finalTotal amountPaid createdAt carriedForwardTo") : [];

  function startOf(bill: Invoice): Date {
    if (!bill.previousBalance || !bill.customerId) return bill.billingPeriodStart;
    const earlier = sources.filter(source =>
      source.customerId.equals(bill.customerId._id) &&
      source.billingPeriodEnd < bill.billingPeriodStart
    );
    const linked = earlier.filter(source => source.carriedForwardTo?.equals(bill._id));
    // Older bills did not store the destination. Only use an unambiguous match.
    const legacy = earlier.filter(source => !source.carriedForwardTo &&
      source.createdAt < bill.createdAt &&
      Math.abs(source.finalTotal - source.amountPaid - bill.previousBalance) < 0.005);
    const included = linked.length ? linked : legacy.length === 1 ? legacy : [];
    return included.reduce((earliest, source) => {
      const start = startOf(source);
      return start < earliest ? start : earliest;
    }, bill.billingPeriodStart);
  }
  return startOf;
}
