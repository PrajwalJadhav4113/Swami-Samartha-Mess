"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { ArrowRight, Layers, Receipt, PlusCircle, Search, Filter, Calendar, FileText, Loader2, IndianRupee, UserRound } from "lucide-react";
import Link from "next/link";
import { formatBillingPeriod } from "@/lib/date-utils";
import useSWR from "swr";

const fetcher = async <T,>(url: string): Promise<T> => {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || "Failed to load billing data");
  }
  return response.json();
};

interface CustomerSummary {
  _id: string;
  name: string;
  advanceBalance?: number;
}

interface BillItem {
  _id: string;
  billNumber: string;
  customerId: {
    _id: string;
    name: string;
    mobile: string;
    pricingType?: "normal" | "special";
  };
  billingPeriodStart: string;
  billingPeriodEnd: string;
  finalTotal: number;
  amountPaid: number;
  paymentStatus: "pending" | "paid" | "partially_paid";
  createdAt: string;
}

// SWR cache keys — centralised so invalidation is consistent
const BILLS_KEY = "/api/owner/billing";
const CUSTOMERS_KEY = "/api/owner/customers?limit=100";

function previousMonth() {
  const today = new Date();
  return new Date(Date.UTC(today.getFullYear(), today.getMonth() - 1, 1)).toISOString().slice(0, 7);
}

function monthDates(month: string) {
  const [year, number] = month.split("-").map(Number);
  return {
    startDate: month + "-01",
    endDate: new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10),
  };
}

function BillingEngineContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { success, error } = useToast();

  // Form states
  const [customerId, setCustomerId] = useState("");
  const [billingMonth, setBillingMonth] = useState(previousMonth);
  const [customDates, setCustomDates] = useState<ReturnType<typeof monthDates> | null>(null);
  const { startDate, endDate } = customDates ?? monthDates(billingMonth);
  const [discount, setDiscount] = useState("0");
  const [advancePayment, setAdvancePayment] = useState("0");
  const [notes, setNotes] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [previewData, setPreviewData] = useState<any>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  // Search & Filter list states
  const [search, setSearch] = useState("");
  const [customerFilter, setCustomerFilter] = useState<BillItem["customerId"] | null>(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<string>("all");
  const [updatingBillId, setUpdatingBillId] = useState<string | null>(null);

  const billsKey =
    selectedMonth === "all" ? BILLS_KEY : `${BILLS_KEY}?month=${selectedYear}-${selectedMonth}`;
  const {
    data: billsData,
    error: billsError,
    isLoading: billsLoading,
    mutate: mutateBills,
  } = useSWR<BillItem[]>(billsKey, fetcher, {
    revalidateOnFocus: true,
    dedupingInterval: 5000,
  });

  const { data: customersData, mutate: mutateCustomers } = useSWR<{ customers: CustomerSummary[] }>(
    CUSTOMERS_KEY,
    fetcher,
    { revalidateOnFocus: false, dedupingInterval: 30000 }
  );

  const bills = billsData ?? [];
  const customers = customersData?.customers ?? [];

  useEffect(() => {
    if (billsError) error(billsError.message || "Failed to load generated bills");
  }, [billsError, error]);

  const billingYears = Array.from({ length: 12 }, (_, i) => new Date().getFullYear() + 1 - i);
  const monthsList = [
    { value: "01", label: "January" },
    { value: "02", label: "February" },
    { value: "03", label: "March" },
    { value: "04", label: "April" },
    { value: "05", label: "May" },
    { value: "06", label: "June" },
    { value: "07", label: "July" },
    { value: "08", label: "August" },
    { value: "09", label: "September" },
    { value: "10", label: "October" },
    { value: "11", label: "November" },
    { value: "12", label: "December" },
  ];

  const handleUpdateBillStatus = async (billId: string, status: "paid" | "pending") => {
    setUpdatingBillId(billId);
    // Optimistic update — immediately reflect new status in UI
    mutateBills(
      (prev) =>
        prev?.map((b) =>
          b._id === billId ? { ...b, paymentStatus: status, amountPaid: status === "paid" ? b.finalTotal : 0 } : b
        ),
      false // don't revalidate yet
    );
    try {
      const res = await fetch(`/api/owner/billing/${billId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentStatus: status }),
      });

      if (res.ok) {
        success(
          status === "paid" ? "Invoice marked as paid" : "Invoice marked as pending",
          "Invoice Updated"
        );
        mutateBills();
      } else {
        throw new Error();
      }
    } catch (err) {
      error("Failed to update payment status");
      // Roll back optimistic update on failure
      mutateBills();
    } finally {
      setUpdatingBillId(null);
    }
  };

  // Pre-fill customer ID if passed in URL
  useEffect(() => {
    const custParam = searchParams.get("customerId");
    if (custParam) {
      setCustomerId(custParam);
      setShowAddForm(true);

      setBillingMonth(previousMonth());
      setCustomDates(null);
    }
  }, [searchParams]);

  const loadPreview = async (previousBillMode?: "combine" | "separate") => {
    if (!customerId || !startDate || !endDate) {
      error("Customer and Period dates are required");
      return;
    }

    if (endDate < startDate) {
      error("End date must be on or after the start date.");
      return;
    }

    setPreviewLoading(true);
    try {
      const res = await fetch("/api/owner/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          startDate,
          endDate,
          discount: parseFloat(discount) || 0,
          advancePayment: parseFloat(advancePayment) || 0,
          notes,
          preview: true,
          previousBillMode,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch bill preview");

      setPreviewData(data);
      setShowPreview(true);
    } catch (err: any) {
      error(err.message || "Error fetching bill preview");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmGenerate = async () => {
    setGenerating(true);
    try {
      const res = await fetch("/api/owner/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          startDate,
          endDate,
          discount: parseFloat(discount) || 0,
          advancePayment: parseFloat(advancePayment) || 0,
          notes,
          preview: false,
          previousBillMode: previewData.previousBillMode,
          expectedPeriod: previewData.period,
        }),
      });

      const data = await res.json();

      if (data.alreadyBilledResult || res.status === 422) {
        setPreviewData(data);
        mutateBills();
        return;
      }
      if (res.status === 409) setShowPreview(false);

      if (!res.ok) throw new Error(data.error || "Failed to generate bill");

      success(
        previewData.updateBillNumber ? "Updated invoice " + data.billNumber : "Created invoice " + data.billNumber,
        previewData.updateBillNumber ? "Bill Updated" : "Bill Generated"
      );

      // Invalidate ALL related caches — new bill may affect customer advance balance too
      await Promise.all([
        mutateBills(),       // bills list
        mutateCustomers(),   // customer advance balances may have changed
      ]);

      // Reset form
      setCustomerId("");
      setCustomDates(null);
      setDiscount("0");
      setAdvancePayment("0");
      setNotes("");
      setShowAddForm(false);
      setShowPreview(false);
      setPreviewData(null);

      // Clean query params
      if (searchParams.get("customerId")) {
        router.replace("/owner/billing");
      }
    } catch (err: any) {
      error(err.message || "Error generating bill");
    } finally {
      setGenerating(false);
    }
  };


  // Filter bills list locally
  const loading = billsLoading;
  const billCustomers = React.useMemo(() => {
    const byId = new Map<string, BillItem["customerId"]>();
    // Keep the selection visible even when the next month has no matching bills.
    if (customerFilter) byId.set(customerFilter._id, customerFilter);
    for (const { customerId } of billsData ?? []) {
      if (customerId?._id) byId.set(customerId._id, customerId);
    }
    return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [billsData, customerFilter]);

  const filteredBills = bills.filter((b) => {
    if (customerFilter && b.customerId?._id !== customerFilter._id) return false;
    const custName = b.customerId?.name || "";
    const billNum = b.billNumber || "";
    const matchesSearch =
      custName.toLowerCase().includes(search.toLowerCase()) ||
      billNum.toLowerCase().includes(search.toLowerCase());

    const matchesStatus = statusFilter === "" || b.paymentStatus === statusFilter;

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Billing Engine</h2>
          <p className="text-sm text-muted-foreground">
            Aggregate meal records, apply discounts, advances, outstanding balances, and generate invoice bills.
          </p>
        </div>
        <button
          onClick={() => {
            setShowAddForm(true);
            setBillingMonth(selectedMonth === "all" ? previousMonth() : selectedYear + "-" + selectedMonth);
            setCustomDates(null);
          }}
          className="inline-flex items-center gap-2 bg-primary hover:bg-primary/95 text-white font-semibold px-4 py-2.5 rounded-xl hover-lift shadow-md transition self-start cursor-pointer"
        >
          <PlusCircle className="h-4.5 w-4.5" />
          <span>Generate Invoice</span>
        </button>
      </div>

      {/* Bill generation Modal */}
      {showAddForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] bg-card border border-border rounded-2xl shadow-2xl overflow-y-auto animate-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <h3 className="font-bold text-base">
                {showPreview ? "Billing Summary Preview" : "Generate Invoice"}
              </h3>
              <button
                onClick={() => {
                  setShowAddForm(false);
                  setShowPreview(false);
                  setPreviewData(null);
                  if (searchParams.get("customerId")) router.replace("/owner/billing");
                }}
                className="text-muted-foreground hover:text-foreground text-sm font-semibold px-2 py-1 rounded-lg hover:bg-muted"
              >
                Close
              </button>
            </div>

            {showPreview && previewData?.requiresChoice ? (
              <div className="space-y-4 p-6">
                <h4 className="text-lg font-bold">Include the previous balance?</h4>
                <div className="rounded-xl border border-border p-4 text-sm space-y-3">
                  <div className="flex justify-between font-semibold">
                    <span>Current meals and extras</span><span>&#8377;{previewData.currentCharges}</span>
                  </div>
                  {previewData.previousBills.map((prior: { billNumber: string; start: string; end: string; outstanding: number }) => (
                    <div key={prior.billNumber} className="flex items-center justify-between gap-3 text-muted-foreground">
                      <span>{prior.billNumber}<small className="block">{formatBillingPeriod(prior.start, prior.end)}</small></span>
                      <span>&#8377;{prior.outstanding}</span>
                    </div>
                  ))}
                  <div className="flex justify-between border-t border-border pt-3 font-semibold">
                    <span>Previous unpaid balance</span><span>&#8377;{previewData.outstandingTotal}</span>
                  </div>
                </div>
                <div className="space-y-2">
                  <button type="button" disabled={previewLoading} onClick={() => loadPreview("combine")}
                    className="flex w-full items-center gap-3 rounded-xl bg-orange-400 px-4 py-3.5 text-left text-slate-950 shadow-sm transition hover:bg-orange-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-400 cursor-pointer disabled:opacity-60">
                    <Layers className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="flex-1">
                      <span className="block text-base font-extrabold">Add previous bill</span>
                      <span className="block text-xs font-semibold">{formatBillingPeriod(previewData.combinedStart, previewData.invoiceEnd, "mediumDate")}</span>
                    </span>
                    <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                  </button>
                  <p className="px-1 text-xs text-muted-foreground">Combine the balances into one invoice. Earlier bills will close for payment.</p>
                </div>
                <div className="space-y-2">
                  <button type="button" disabled={previewLoading} onClick={() => loadPreview("separate")}
                    className="flex w-full items-center gap-3 rounded-xl bg-blue-700 px-4 py-3.5 text-left text-white shadow-sm transition hover:bg-blue-600 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-500 cursor-pointer disabled:opacity-60">
                    <Receipt className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="flex-1">
                      <span className="block text-base font-extrabold">Create separate bill</span>
                      <span className="block text-xs font-semibold">{formatBillingPeriod(previewData.invoiceStart, previewData.invoiceEnd, "mediumDate")}</span>
                    </span>
                    <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                  </button>
                  <p className="px-1 text-xs text-muted-foreground">Bill only this period. Earlier invoices stay payable separately.</p>
                </div>
                <button type="button" disabled={previewLoading} onClick={() => setShowPreview(false)}
                  className="text-sm font-semibold text-muted-foreground hover:text-foreground cursor-pointer">Back to edit</button>
              </div>
            ) : showPreview && previewData ? (
              <div className="p-6 space-y-4">
                {/* Summary Row */}
                <div className="grid grid-cols-3 gap-3 bg-muted/50 p-4 rounded-xl text-center border border-border/50">
                  <div>
                    <span className="text-[10px] text-muted-foreground uppercase font-bold block">Total Consumed</span>
                    <span className="text-sm font-extrabold text-foreground">₹{previewData.totalConsumption}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground uppercase font-bold block">Already Billed</span>
                    <span className="text-sm font-extrabold text-rose-600">₹{previewData.alreadyBilled}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground uppercase font-bold block">Unbilled Now</span>
                    <span className="text-sm font-extrabold text-emerald-600">₹{previewData.unbilledConsumption}</span>
                  </div>
                </div>

                {/* Date Ranges Detail Row */}
                <div className="space-y-1.5 p-3.5 bg-card border border-border rounded-xl text-xs">
                  <div className="flex flex-wrap justify-between gap-1">
                    <span className="text-muted-foreground font-semibold">{previewData.invoiceStart ? "Invoice period" : "Selected period"}</span>
                    <span className="font-bold">
                      {formatBillingPeriod(previewData.invoiceStart ?? startDate, previewData.invoiceEnd ?? endDate, "mediumDate")}
                    </span>
                  </div>
                  {previewData.alreadyBilledDatesRange && previewData.alreadyBilledDatesRange !== "None" && (
                    <div className="flex justify-between text-rose-600">
                      <span className="font-semibold">Billed dates</span>
                      <span className="font-bold">{previewData.alreadyBilledDatesRange}</span>
                    </div>
                  )}
                  {previewData.unbilledDatesRange && previewData.unbilledDatesRange !== "None" && (
                    <div className="flex justify-between text-emerald-600">
                      <span className="font-semibold">New charges on</span>
                      <span className="font-bold">{previewData.unbilledDatesRange}</span>
                    </div>
                  )}
                </div>

                {previewData.unbilledConsumption === 0 ? (
                  <div className="space-y-4 py-2">
                    <div className={`border p-4 rounded-xl text-xs space-y-1 ${previewData.alreadyBilledResult
                      ? "bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/40 text-amber-700 dark:text-amber-400"
                      : "bg-rose-50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/40 text-rose-700 dark:text-rose-400"
                      }`}>
                      <span className="font-bold block text-sm">
                        {previewData.alreadyBilledResult
                          ? "Duplicate bill blocked"
                          : "No unbilled consumption found!"}
                      </span>
                      <span>
                        {previewData.alreadyBilledResult
                          ? "No new meals or extras remain. To replace a bill, open it and choose Delete Bill first. Deleting a bill also deletes its linked payments."
                          : "No billable meals or extras were recorded for these dates."}
                      </span>
                    </div>

                    {previewData.existingBills && previewData.existingBills.length > 0 && (
                      <div className="space-y-2">
                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">Existing Bills for this range:</span>
                        <div className="divide-y divide-border border border-border rounded-xl bg-card overflow-hidden">
                          {previewData.existingBills.map((b: any) => (
                            <div key={b._id} className="p-3 flex items-center justify-between hover:bg-muted/10 text-xs">
                              <div>
                                <span className="font-bold text-foreground block">{b.billNumber}</span>
                                <span className="text-[10px] text-muted-foreground">
                                  {formatBillingPeriod(b.billingPeriodStart, b.billingPeriodEnd)} &middot; {b.paymentStatus.replace("_", " ")}
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="font-bold text-foreground">₹{b.finalTotal}</span>
                                <Link
                                  href={`/owner/billing/${b._id}`}
                                  className="px-2.5 py-1.5 border border-border bg-card hover:bg-muted font-bold rounded-lg text-[10px] transition"
                                >
                                  View Bill
                                </Link>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                ) : (
                  <div className="space-y-4">
                    {previewData.updateBillNumber ? (
                      <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
                        <p className="font-bold">Update unpaid invoice {previewData.updateBillNumber}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatBillingPeriod(previewData.invoiceStart, previewData.invoiceEnd, "mediumDate")}
                          {" "}&middot; The same invoice number will be kept.
                        </p>
                      </div>
                    ) : previewData.supplement && (
                      <p className="rounded-xl bg-muted p-3 text-sm">
                        A separate invoice will cover only the new meals and extras. Previous invoices and payments will stay unchanged.
                      </p>
                    )}
                    {previewData.outstandingTotal > 0 && (
                      <div className="rounded-xl bg-muted p-3 text-sm">
                        <p>{previewData.previousBillMode === "combine"
                          ? "The previous balance is included. Earlier invoices will close for payment."
                          : "The previous balance stays on the earlier invoices."}</p>
                        <button type="button" disabled={previewLoading || generating} onClick={() => loadPreview()}
                          className="mt-2 text-primary font-semibold cursor-pointer">Change choice</button>
                      </div>
                    )}
                    {/* Itemized Table */}
                    <div className="space-y-2">
                      <span className="text-xs font-bold text-muted-foreground uppercase block">Unbilled Breakdown</span>
                      <div className="border border-border rounded-xl overflow-hidden bg-card text-xs max-h-48 overflow-y-auto">
                        <table className="w-full text-left">
                          <thead>
                            <tr className="bg-muted/70 text-[10px] uppercase font-bold text-muted-foreground border-b border-border">
                              <th className="px-3 py-2">Item Description</th>
                              <th className="px-3 py-2 text-center">Qty</th>
                              <th className="px-3 py-2 text-right">Rate</th>
                              <th className="px-3 py-2 text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/60 font-semibold text-foreground">
                            {previewData.mealDetails.map((m: any) => (
                              <tr key={m.type} className="hover:bg-muted/5">
                                <td className="px-3 py-2 capitalize">{m.type.replace("_", " ")}</td>
                                <td className="px-3 py-2 text-center">{m.quantity}</td>
                                <td className="px-3 py-2 text-right">₹{m.rate}</td>
                                <td className="px-3 py-2 text-right">₹{m.amount}</td>
                              </tr>
                            ))}
                            {previewData.extraItemsDetails.map((e: any, idx: number) => (
                              <tr key={idx} className="hover:bg-muted/5">
                                <td className="px-3 py-2">{e.name}</td>
                                <td className="px-3 py-2 text-center">{e.quantity}</td>
                                <td className="px-3 py-2 text-right">₹{e.rate}</td>
                                <td className="px-3 py-2 text-right">₹{e.amount}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Summary Math */}
                    <div className="border-t border-border pt-3 space-y-2 text-xs font-bold">
                      {previewData.updateBillNumber && (
                        <div className="flex justify-between">
                          <span>Previous invoice total</span>
                          <span>&#8377;{previewData.previousTotal}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-muted-foreground font-semibold">{previewData.updateBillNumber ? "New meals and extras" : "Current meals and extras"}</span>
                        <span>{previewData.updateBillNumber && "+ "}&#8377;{previewData.unbilledConsumption}</span>
                      </div>
                      {previewData.previousBalance > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground font-semibold">Previous Outstanding:</span>
                          <span className="text-rose-600">+ ₹{previewData.previousBalance}</span>
                        </div>
                      )}
                      {previewData.discount > 0 && (
                        <div className="flex justify-between text-emerald-600">
                          <span>Discount Applied:</span>
                          <span>- ₹{previewData.discount}</span>
                        </div>
                      )}
                      {(customers.find(c => c._id === customerId)?.advanceBalance || 0) > 0 && (
                        <div className="flex justify-between text-indigo-600">
                          <span>Available Advance Credit:</span>
                          <span>₹{customers.find(c => c._id === customerId)?.advanceBalance || 0}</span>
                        </div>
                      )}
                      {previewData.advancePayment > 0 && (
                        <div className="flex justify-between text-emerald-600">
                          <span>Advance Credit Applied:</span>
                          <span>- ₹{previewData.advancePayment}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-sm font-extrabold border-t border-border pt-2 text-foreground">
                        <span>{previewData.updateBillNumber ? "Revised invoice total" : "Amount payable"}</span>
                        <span className="text-primary text-base">₹{previewData.finalTotal}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Footer Controls */}
                <div className="border-t border-border pt-4 flex gap-3 justify-between">
                  <button
                    type="button"
                    onClick={() => setShowPreview(false)}
                    className="px-4 py-2 border border-border hover:bg-muted text-sm font-semibold rounded-xl transition cursor-pointer"
                  >
                    Back to Edit
                  </button>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddForm(false);
                        setShowPreview(false);
                        setPreviewData(null);
                        if (searchParams.get("customerId")) router.replace("/owner/billing");
                      }}
                      className="px-4 py-2 hover:bg-muted text-sm text-muted-foreground font-semibold rounded-xl transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    {previewData.unbilledConsumption > 0 && (
                      <button
                        type="button"
                        onClick={handleConfirmGenerate}
                        disabled={generating || previewLoading}
                        className="px-4 py-2 bg-primary hover:bg-primary/95 text-white font-semibold text-sm rounded-xl hover-lift shadow transition flex items-center gap-1.5 cursor-pointer"
                      >
                        {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                        <span>
                          {previewData.updateBillNumber ? "Update Unpaid Bill" : previewData.supplement ? "Generate Separate Bill" : "Confirm & Generate Bill"}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={(event) => { event.preventDefault(); void loadPreview(); }} className="p-6 space-y-4">
                <div>
                  <label className="text-xs font-bold text-muted-foreground uppercase block mb-1">
                    Select Customer
                  </label>
                  <select
                    required
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-muted border border-transparent rounded-lg focus:outline-none focus:bg-card text-sm font-semibold cursor-pointer"
                  >
                    <option value="">-- Choose Customer --</option>
                    {customers.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <fieldset className="space-y-3 min-w-0">
                  <legend className="text-xs font-bold text-muted-foreground uppercase">Billing period</legend>
                  <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
                    {["Full month", "Custom dates"].map((label, index) => {
                      const active = Boolean(customDates) === (index === 1);
                      return (
                        <button
                          key={label}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setCustomDates(index === 0 ? null : { startDate, endDate })}
                          className={`rounded-lg px-2 py-2 text-sm font-semibold cursor-pointer transition ${active
                            ? "bg-card text-primary shadow-sm"
                            : "text-muted-foreground hover:text-foreground"}`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  {customDates ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="text-xs font-semibold text-muted-foreground">
                        Start date
                        <input
                          type="date"
                          required
                          value={startDate}
                          onChange={(e) => setCustomDates({ startDate: e.target.value, endDate })}
                          className="mt-1 w-full rounded-lg border border-border bg-muted px-3 py-2 text-sm text-foreground"
                        />
                      </label>
                      <label className="text-xs font-semibold text-muted-foreground">
                        End date
                        <input
                          type="date"
                          required
                          min={startDate}
                          value={endDate}
                          onChange={(e) => setCustomDates({ startDate, endDate: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-border bg-muted px-3 py-2 text-sm text-foreground"
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-[3fr_2fr] gap-3">
                        <select
                          aria-label="Billing month"
                          value={billingMonth.slice(5)}
                          onChange={(e) => setBillingMonth(billingMonth.slice(0, 5) + e.target.value)}
                          className="rounded-lg border border-border bg-muted px-3 py-2 text-sm font-semibold cursor-pointer"
                        >
                          {monthsList.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                        </select>
                        <select
                          aria-label="Billing year"
                          value={billingMonth.slice(0, 4)}
                          onChange={(e) => setBillingMonth(e.target.value + billingMonth.slice(4))}
                          className="rounded-lg border border-border bg-muted px-3 py-2 text-sm font-semibold cursor-pointer"
                        >
                          {billingYears.map(year => <option key={year} value={year}>{year}</option>)}
                        </select>
                      </div>
                      <p aria-live="polite" className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Calendar className="h-4 w-4" />
                        {formatBillingPeriod(startDate, endDate, "mediumDate")}
                      </p>
                    </div>
                  )}
                </fieldset>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-muted-foreground uppercase block mb-1">
                      Discount (₹)
                    </label>
                    <input
                      type="number"
                      value={discount}
                      onChange={(e) => setDiscount(e.target.value)}
                      placeholder="0"
                      className="w-full px-3 py-2 bg-muted border border-transparent rounded-lg focus:border-primary/20 focus:bg-card focus:outline-none transition text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-muted-foreground uppercase block mb-1">
                      Advance Credit to Apply (₹)
                    </label>
                    <div className="space-y-1">
                      <input
                        type="number"
                        value={advancePayment}
                        onChange={(e) => setAdvancePayment(e.target.value)}
                        placeholder="0"
                        className="w-full px-3 py-2 bg-muted border border-transparent rounded-lg focus:border-primary/20 focus:bg-card focus:outline-none transition text-sm font-semibold"
                      />
                      <span className="text-[10px] text-muted-foreground block font-semibold">
                        Available credit: <span className="text-indigo-600 font-bold">₹{customers.find(c => c._id === customerId)?.advanceBalance || 0}</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-muted-foreground uppercase block mb-1">
                    Notes
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Adjusted from credit note"
                    className="w-full px-3 py-2 bg-muted border border-transparent rounded-lg focus:border-primary/20 focus:bg-card focus:outline-none transition text-sm font-semibold"
                  />
                </div>

                <div className="border-t border-border pt-4 flex gap-3 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddForm(false);
                      setShowPreview(false);
                      setPreviewData(null);
                      if (searchParams.get("customerId")) router.replace("/owner/billing");
                    }}
                    className="px-4 py-2 border border-border hover:bg-muted text-sm font-semibold rounded-xl transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={previewLoading}
                    className="px-4 py-2 bg-primary hover:bg-primary/95 text-white font-semibold text-sm rounded-xl hover-lift shadow transition flex items-center gap-1.5 cursor-pointer"
                  >
                    {previewLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    <span>Calculate & Preview</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Month Navigation Tabs Bar (FEAT-007) */}
      <div className="bg-card border border-border p-4 rounded-2xl shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-4.5 w-4.5 text-primary" />
            <h3 className="font-bold text-sm text-foreground">Billing Period Selector</h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Year:</span>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-muted border border-border rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer focus:outline-none"
            >
              {billingYears.map((yr) => (
                <option key={yr} value={yr}>{yr}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Scrollable Month Navigation Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedMonth("all")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${selectedMonth === "all"
              ? "bg-primary text-white shadow-sm glow-primary"
              : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
          >
            All Months
          </button>
          {monthsList.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => setSelectedMonth(m.value)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${selectedMonth === m.value
                ? "bg-primary text-white shadow-sm glow-primary"
                : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filters Search Bar */}
      <div className="grid gap-4 sm:grid-cols-[1fr_11rem] xl:grid-cols-[1fr_17rem_11rem]">
        <div className="relative min-w-0 sm:col-span-2 xl:col-span-1">
          <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-muted-foreground">
            <Search className="h-4 w-4" />
          </span>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search bills by customer name or bill number"
            placeholder="Search by customer name or bill number"
            className="w-full pl-9 pr-4 py-2.5 bg-card border border-border rounded-xl focus:border-primary/20 focus:outline-none transition text-sm font-medium"
          />
        </div>

        <div className="relative flex items-center min-w-0">
          <UserRound className="absolute left-3 h-4 w-4 text-muted-foreground pointer-events-none" />
          <select
            aria-label="Filter bills by customer"
            value={customerFilter?._id ?? ""}
            onChange={(e) => setCustomerFilter(billCustomers.find((c) => c._id === e.target.value) ?? null)}
            className="w-full min-w-0 truncate pl-9 pr-2 py-2.5 bg-card border border-border rounded-xl text-sm font-semibold focus:outline-none focus:border-primary cursor-pointer"
          >
            <option value="">All Customers</option>
            {billCustomers.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="relative flex items-center w-full sm:w-44 flex-shrink-0">
          <span className="absolute left-3 text-muted-foreground pointer-events-none">
            <Filter className="h-3.5 w-3.5" />
          </span>
          <select
            aria-label="Filter bills by payment status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full pl-8.5 pr-8 py-2.5 bg-card border border-border rounded-xl text-sm font-semibold focus:outline-none focus:border-primary/20 appearance-none cursor-pointer"
          >
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="paid">Paid</option>
          </select>
        </div>
      </div>

      {/* Invoice Ledger Table */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <Loader2 className="h-8 w-8 text-primary animate-spin" />
          <p className="text-sm text-muted-foreground">Retrieving invoices...</p>
        </div>
      ) : filteredBills.length === 0 ? (
        <div className="bg-card border border-border p-12 text-center rounded-2xl">
          <Receipt className="h-10 w-10 text-muted-foreground/60 mx-auto mb-3" />
          <h4 className="font-bold text-sm">No Bills Found</h4>
          <p className="text-xs text-muted-foreground max-w-xs mx-auto mt-1">
            Try another billing period, clear your search, or change the customer or payment status.
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
          {/* Desktop view */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-muted-foreground text-xs font-bold uppercase">
                  <th className="px-6 py-4">Bill Number</th>
                  <th className="px-6 py-4">Customer Name</th>
                  <th className="px-6 py-4">Billing Period</th>
                  <th className="px-6 py-4">Final Total</th>
                  <th className="px-6 py-4">Outstanding</th>
                  <th className="px-6 py-4">Payment Status</th>
                  <th className="px-6 py-4 text-right">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-medium">
                {filteredBills.map((b) => (
                  <tr key={b._id} className="hover:bg-muted/10 transition">
                    <td className="px-6 py-4 font-bold">{b.billNumber}</td>
                    <td className="px-6 py-4 flex items-center gap-1.5">
                      {b.customerId?.pricingType === "special" && (
                        <span className="text-amber-500 font-extrabold" title="Special Customer">⭐</span>
                      )}
                      <span>{b.customerId?.name || "Unknown"}</span>
                    </td>
                    <td className="px-6 py-4 text-xs text-muted-foreground">
                      {formatBillingPeriod(b.billingPeriodStart, b.billingPeriodEnd)}
                    </td>
                    <td className="px-6 py-4">₹{b.finalTotal}</td>
                    <td className="px-6 py-4 text-rose-600">₹{b.finalTotal - b.amountPaid}</td>
                    <td className="px-6 py-4 capitalize">
                      <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${b.paymentStatus === "paid" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400" :
                        b.paymentStatus === "partially_paid" ? "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400" :
                          "bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-400"
                        }`}>
                        {b.paymentStatus.replace("_", " ")}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right flex items-center justify-end gap-2">
                      {b.paymentStatus !== "paid" ? (
                        <button
                          disabled={updatingBillId === b._id}
                          onClick={() => handleUpdateBillStatus(b._id, "paid")}
                          className="text-[10px] bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 font-bold px-2.5 py-1.5 rounded-lg border border-emerald-200/50 transition cursor-pointer"
                        >
                          {updatingBillId === b._id ? "..." : "Settle"}
                        </button>
                      ) : (
                        <button
                          disabled={updatingBillId === b._id}
                          onClick={() => handleUpdateBillStatus(b._id, "pending")}
                          className="text-[10px] bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/20 dark:hover:bg-amber-950/40 text-amber-600 dark:text-amber-400 font-bold px-2.5 py-1.5 rounded-lg border border-amber-200/50 transition cursor-pointer"
                        >
                          {updatingBillId === b._id ? "..." : "Reset"}
                        </button>
                      )}
                      <Link
                        href={`/owner/billing/${b._id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-border bg-card hover:bg-muted text-xs font-semibold rounded-lg transition"
                      >
                        <FileText className="h-3.5 w-3.5 text-primary" />
                        <span>Open Bill</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile view */}
          <div className="block md:hidden divide-y divide-border">
            {filteredBills.map((b) => (
              <div key={b._id} className="p-4 space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="font-bold text-sm block">{b.billNumber}</span>
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1 mt-0.5">
                      {b.customerId?.pricingType === "special" && (
                        <span className="text-amber-500 font-extrabold" title="Special Customer">⭐</span>
                      )}
                      <span>{b.customerId?.name || "Unknown"}</span>
                    </span>
                  </div>
                  <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${b.paymentStatus === "paid" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400" :
                    b.paymentStatus === "partially_paid" ? "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400" :
                      "bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-400"
                    }`}>
                    {b.paymentStatus.replace("_", " ")}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-muted-foreground block">Period</span>
                    <span className="font-semibold block truncate">
                      {formatBillingPeriod(b.billingPeriodStart, b.billingPeriodEnd, "shortDate")}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground block">Total</span>
                    <span className="font-bold block text-foreground">₹{b.finalTotal}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground block">Outstanding</span>
                    <span className="font-bold block text-rose-600">₹{b.finalTotal - b.amountPaid}</span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/40">
                  {b.paymentStatus !== "paid" ? (
                    <button
                      disabled={updatingBillId === b._id}
                      onClick={() => handleUpdateBillStatus(b._id, "paid")}
                      className="text-[10px] bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 font-bold px-2.5 py-1.5 rounded-lg border border-emerald-200/50 transition cursor-pointer"
                    >
                      {updatingBillId === b._id ? "..." : "Settle"}
                    </button>
                  ) : (
                    <button
                      disabled={updatingBillId === b._id}
                      onClick={() => handleUpdateBillStatus(b._id, "pending")}
                      className="text-[10px] bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/20 dark:hover:bg-amber-950/40 text-amber-600 dark:text-amber-400 font-bold px-2.5 py-1.5 rounded-lg border border-amber-200/50 transition cursor-pointer"
                    >
                      {updatingBillId === b._id ? "..." : "Reset"}
                    </button>
                  )}
                  <Link
                    href={`/owner/billing/${b._id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-border bg-card hover:bg-muted text-xs font-semibold rounded-lg transition"
                  >
                    <FileText className="h-3.5 w-3.5 text-primary" />
                    <span>Open Bill</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function BillingEngine() {
  return (
    <Suspense fallback={
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
        <p className="text-sm text-muted-foreground">Loading bills workspace...</p>
      </div>
    }>
      <BillingEngineContent />
    </Suspense>
  );
}
