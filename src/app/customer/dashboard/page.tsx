"use client";

import React, { useState, useEffect } from "react";
import { useToast } from "@/components/ui/Toast";
import { Utensils, AlertCircle, CircleDollarSign, CalendarDays, CreditCard, Clock, IndianRupee, Loader2 } from "lucide-react";
import { UpiPaymentCard } from "../UpiPaymentCard";
import { formatBillingPeriod } from "@/lib/date-utils";
import type { MonthlyActivity } from "@/lib/customer-activity";
import MonthlyActivityCharts from "./MonthlyActivityCharts";
import Link from "next/link";

interface DashboardData {
  todayMeal: {
    morningMeal: "none" | "half" | "full";
    nightMeal: "none" | "half" | "full";
    notes: string;
  };
  todayHoliday: { reason: string } | null;
  outstandingAmount: number;
  advanceBalance: number;
  monthlyActivity: MonthlyActivity[];
  recentPayments: any[];
  menuItems: any[];
  latestBill?: {
    _id: string;
    billNumber: string;
    finalTotal: number;
    amountPaid: number;
    paymentStatus: string;
    billingPeriodStart: string;
    billingPeriodEnd: string;
    createdAt: string;
  } | null;
}


export default function CustomerDashboard() {
  const { error } = useToast();
  
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadDashboard() {
      try {
        const res = await fetch("/api/customer/dashboard");
        if (!res.ok) throw new Error("Could not load your details");
        const dashboardData = await res.json();
        setData(dashboardData);

      } catch (err: any) {
        error(err.message || "Could not load today’s details");
      } finally {
        setLoading(false);
      }
    }

    loadDashboard();
  }, [error]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
        <p className="text-sm text-muted-foreground">Loading your details...</p>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Title Header */}
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold tracking-tight">My Tiffins</h2>
        <p className="text-sm text-muted-foreground">
          Check your tiffins and amount due. Scan the QR to pay.
        </p>
      </div>

      {/* FEAT-004: New Bill Available Notification Card */}
      {data.latestBill && data.latestBill.paymentStatus !== "paid" && (
        <div className="bg-gradient-to-r from-violet-600 to-indigo-600 text-white p-6 rounded-3xl shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[10px] bg-white/20 uppercase font-black tracking-wider px-2.5 py-0.5 rounded-full">
                New Bill Available
              </span>
              <span className="text-xs text-white/80 font-semibold">
                {formatBillingPeriod(data.latestBill.billingPeriodStart, data.latestBill.billingPeriodEnd, "mediumDate")}
              </span>
            </div>
            <h3 className="text-xl font-extrabold tracking-tight">
              Bill #{data.latestBill.billNumber}
            </h3>
            <p className="text-xs text-white/90">
              Amount to Pay: <span className="font-black text-white text-sm">₹{data.latestBill.finalTotal - data.latestBill.amountPaid}</span> • Status: <span className="font-bold capitalize">{data.latestBill.paymentStatus.replace("_", " ")}</span>
            </p>
          </div>
          <Link
            href={`/customer/bills/${data.latestBill._id}`}
            className="inline-flex items-center justify-center gap-2 bg-white text-indigo-700 font-extrabold text-xs px-5 py-3 rounded-xl hover:bg-white/90 transition shadow-sm self-start md:self-auto cursor-pointer"
          >
            <span>View & Pay Bill</span>
            <CreditCard className="h-4 w-4" />
          </Link>
        </div>
      )}

      {/* Grid Status Metrics */}
      <div className={`grid grid-cols-1 md:grid-cols-3 ${data.advanceBalance > 0 ? "lg:grid-cols-4" : ""} gap-5`}>
        {/* Today's meals */}
        <div className="bg-card border border-border p-5 rounded-2xl shadow-sm flex items-start gap-4">
          <div className="h-12 w-12 rounded-xl bg-violet-100 dark:bg-violet-950/50 flex items-center justify-center text-primary flex-shrink-0">
            <Utensils className="h-5 w-5" />
          </div>
          <div>
            <span className="text-xs text-muted-foreground font-semibold block">Today's Meals Status</span>
            <div className="mt-2 space-y-1">
              <div className="flex items-center gap-1.5 text-sm font-bold">
                <span className="text-muted-foreground text-xs font-semibold">Lunch:</span>
                <span className={`capitalize text-xs ${
                  data.todayMeal.morningMeal === "none" ? "text-muted-foreground" : "text-primary"
                }`}>
                  {data.todayMeal.morningMeal}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-sm font-bold">
                <span className="text-muted-foreground text-xs font-semibold">Dinner:</span>
                <span className={`capitalize text-xs ${
                  data.todayMeal.nightMeal === "none" ? "text-muted-foreground" : "text-primary"
                }`}>
                  {data.todayMeal.nightMeal}
                </span>
              </div>
            </div>
            {data.todayMeal.notes && (
              <span className="text-[10px] text-muted-foreground font-semibold block mt-1.5">
                Note: {data.todayMeal.notes}
              </span>
            )}
          </div>
        </div>

        {/* Holiday alert or Leaf */}
        <div className="bg-card border border-border p-5 rounded-2xl shadow-sm flex items-start gap-4">
          <div className="h-12 w-12 rounded-xl bg-amber-100 dark:bg-amber-950/50 flex items-center justify-center text-amber-600 flex-shrink-0">
            <CalendarDays className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-grow">
            <span className="text-xs text-muted-foreground font-semibold block">Today's Holiday Status</span>
            {data.todayHoliday ? (
              <div className="mt-1">
                <span className="text-sm font-extrabold text-amber-600 block leading-tight">
                  Mess Closed / On Leave
                </span>
                <span className="text-xs text-muted-foreground block truncate mt-0.5">
                  Reason: {data.todayHoliday.reason}
                </span>
              </div>
            ) : (
              <span className="text-sm font-extrabold text-muted-foreground block mt-1">
                No holidays. Mess open!
              </span>
            )}
          </div>
        </div>

        {/* Outstanding bill */}
        <div className="bg-card border border-border p-5 rounded-2xl shadow-sm flex items-start gap-4">
          <div className="h-12 w-12 rounded-xl bg-rose-100 dark:bg-rose-950/50 flex items-center justify-center text-rose-600 flex-shrink-0">
            <CircleDollarSign className="h-5 w-5" />
          </div>
          <div>
            <span className="text-xs text-muted-foreground font-semibold block">Amount Due (Baki)</span>
            <span className="text-2xl font-bold block text-rose-600 mt-1">₹{data.outstandingAmount}</span>
            <Link href="/customer/bills" className="text-[10px] text-primary hover:underline font-semibold uppercase mt-1 block">
              View Bills &rarr;
            </Link>
          </div>
        </div>

        {/* Available Credit */}
        {data.advanceBalance > 0 && (
          <div className="bg-card border border-border p-5 rounded-2xl shadow-sm flex items-start gap-4">
            <div className="h-12 w-12 rounded-xl bg-indigo-100 dark:bg-indigo-950/50 flex items-center justify-center text-indigo-600 flex-shrink-0">
              <IndianRupee className="h-5 w-5" />
            </div>
            <div>
              <span className="text-xs text-muted-foreground font-semibold block">Advance Left</span>
              <span className="text-2xl font-bold block text-indigo-600 mt-1">₹{data.advanceBalance}</span>
              <span className="text-[10px] text-muted-foreground font-semibold mt-1 block">
                This amount will be used for your next bill.
              </span>
            </div>
          </div>
        )}
      </div>

      <MonthlyActivityCharts months={data.monthlyActivity} />

      {/* Main layouts: left = menu & payments, right = upi qr */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Active menu & recent payments */}
        <div className="lg:col-span-8 space-y-6">
          {/* Active menu items */}
          <div className="bg-card border border-border p-6 rounded-2xl shadow-sm space-y-4">
            <h3 className="font-bold text-base flex items-center gap-2">
              <Utensils className="h-5 w-5 text-primary" />
              <span>Menu & Rates</span>
            </h3>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {data.menuItems.map((item) => (
                <div key={item._id} className="p-3.5 bg-muted/40 border border-border rounded-xl flex items-center justify-between">
                  <div>
                    <span className="font-bold text-sm block">{item.name}</span>
                    <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider block mt-0.5">
                      {item.category}
                    </span>
                  </div>
                  <span className="text-emerald-600 font-extrabold text-sm">₹{item.price}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Recent payments */}
          <div className="bg-card border border-border p-6 rounded-2xl shadow-sm space-y-4">
            <h3 className="font-bold text-base flex items-center gap-2">
              <Clock className="h-5 w-5 text-zinc-500" />
              <span>Recent Payments</span>
            </h3>

            {data.recentPayments.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">No payments yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm font-medium">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground text-xs font-bold uppercase">
                      <th className="pb-2">Date</th>
                      <th className="pb-2">Amount Paid</th>
                      <th className="pb-2">Method</th>
                      <th className="pb-2">Bill / Payment ID</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.recentPayments.map((p) => (
                      <tr key={p._id} className="hover:bg-muted/10 transition">
                        <td className="py-3 text-xs">{new Date(p.paymentDate).toLocaleDateString()}</td>
                        <td className="py-3 text-xs text-emerald-600 font-bold">₹{p.amount}</td>
                        <td className="py-3 text-xs uppercase">{p.paymentMode}</td>
                        <td className="py-3 text-[11px] text-muted-foreground">
                          {p.billId ? `Linked: ${p.billId.billNumber}` : p.transactionReference || "Advance"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <UpiPaymentCard className="self-start lg:col-span-4" />
      </div>
    </div>
  );
}
