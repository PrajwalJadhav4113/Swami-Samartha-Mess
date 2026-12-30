"use client";

import React, { useState, useEffect } from "react";
import { useToast } from "@/components/ui/Toast";
import { ArrowRight, CalendarDays, ChevronRight, Clock, Loader2, Moon, ReceiptText, Sun, Utensils } from "lucide-react";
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
  recentPayments: {
    _id: string; paymentDate: string; paymentMode: string; amount: number;
    transactionReference?: string; billId?: { billNumber?: string };
  }[];
  menuItems: { _id: string; name: string; category: string; price: number }[];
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

      } catch (err) {
        error(err instanceof Error ? err.message : "Could not load today’s details");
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

  if (!data) return (
    <div className="surface text-center">Couldn’t load today’s details.{" "}
      <button onClick={() => window.location.reload()} className="font-bold text-primary underline">Try again</button>
    </div>
  );

  const money = (value: number) => "₹" + value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const bill = data.latestBill;

  return (
    <div className="space-y-5 sm:space-y-6">
      <h1 className="page-heading">My tiffins</h1>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="daily-summary flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">Total due (baki)</h2>
            <Link href="/customer/bills" className="flex items-center gap-1 text-sm font-semibold text-[#ffda8d] hover:underline">
              All bills <ChevronRight size={16} />
            </Link>
          </div>
          <strong className="text-4xl tracking-tight tabular-nums">{money(data.outstandingAmount)}</strong>
          {data.advanceBalance > 0 && <p className="text-sm">
            Advance left for your next bill <strong className="ml-1 text-[#ffda8d]">{money(data.advanceBalance)}</strong>
          </p>}
          <Link href="/customer/payments" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#fff6e5] px-4 text-sm font-bold text-[#164735] hover:bg-white">
            Pay by UPI <ArrowRight size={17} />
          </Link>
        </section>

        <section className="surface flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">Today’s meals</h2>
            <Link href="/customer/meals" className="flex items-center gap-1.5 text-sm font-bold text-primary hover:underline">
              <CalendarDays size={16} /> Calendar
            </Link>
          </div>
          <div className="grid grid-cols-2 divide-x divide-border">
            {[
              { name: "Lunch", icon: Sun, size: data.todayMeal.morningMeal },
              { name: "Dinner", icon: Moon, size: data.todayMeal.nightMeal },
            ].map(({ name, icon: Icon, size }) => (
              <div key={name} className="space-y-1 last:pl-4">
                <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <Icon size={19} className={name === "Lunch" ? "text-amber-600" : "text-leaf"} /> {name}
                </span>
                <p className="font-bold capitalize">{size === "none" ? "No entry" : size + " tiffin"}</p>
              </div>
            ))}
          </div>
          {data.todayMeal.notes && <p className="wrap-anywhere text-sm text-muted-foreground">{data.todayMeal.notes}</p>}
          {data.todayHoliday
            ? <p className="rounded-xl bg-accent p-3 text-sm font-bold text-accent-foreground">Closed or on leave · {data.todayHoliday.reason}</p>
            : <p className="flex items-center gap-2 text-sm font-semibold text-leaf"><span className="size-2 rounded-full bg-emerald-600" /> Mess open today</p>}
        </section>
      </div>

      {bill && bill.paymentStatus !== "paid" && (
        <section className="surface flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 font-bold"><ReceiptText size={19} className="text-primary" /> Latest bill · {bill.billNumber}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {formatBillingPeriod(bill.billingPeriodStart, bill.billingPeriodEnd, "mediumDate")} · <span className="capitalize">{bill.paymentStatus.replace("_", " ")}</span>
            </p>
            <p className="mt-2 text-sm">Due on this bill <strong>{money(bill.finalTotal - bill.amountPaid)}</strong></p>
          </div>
          <Link href={`/customer/bills/${bill._id}`} className="action text-sm">View &amp; pay bill <ArrowRight size={17} /></Link>
        </section>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[1.5fr_1fr]">
        <section className="surface">
          <h2 className="mb-2 flex items-center gap-2 font-bold"><Clock size={19} className="text-primary" /> Recent payments</h2>
          {!data.recentPayments.length && <p className="py-4 text-sm text-muted-foreground">No payments yet.</p>}
          <ul className="divide-y divide-border">
            {data.recentPayments.map(p => (
              <li key={p._id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-bold">{new Date(p.paymentDate).toLocaleDateString("en-IN", { dateStyle: "medium" })} · <span className="uppercase">{p.paymentMode.replace("_", " ")}</span></p>
                  <p className="wrap-anywhere text-muted-foreground">{p.billId?.billNumber || p.transactionReference || (p.billId ? "Bill payment" : "Advance")}</p>
                </div>
                <strong className="text-leaf">{money(p.amount)}</strong>
              </li>
            ))}
          </ul>
          <Link href="/customer/payments" className="inline-flex min-h-10 items-center gap-1 text-sm font-bold text-primary">Payment history <ArrowRight size={16} /></Link>
        </section>
        <UpiPaymentCard />
      </div>

      <MonthlyActivityCharts months={data.monthlyActivity} />

      <section className="surface">
        <h2 className="mb-3 flex items-center gap-2 font-bold"><Utensils size={19} className="text-primary" /> Menu &amp; rates</h2>
        <dl className="grid gap-x-8 sm:grid-cols-2">
          {data.menuItems.map(item => (
            <div key={item._id} className="flex items-center justify-between gap-3 border-t border-border py-3 text-sm">
              <dt className="font-bold">{item.name}<span className="block text-xs font-medium text-muted-foreground">{item.category}</span></dt>
              <dd className="font-bold text-leaf">{money(item.price)}</dd>
            </div>
          ))}
        </dl>
        {!data.menuItems.length && <p className="text-sm text-muted-foreground">Ask the mess owner for today’s rates.</p>}
      </section>
    </div>
  );
}
