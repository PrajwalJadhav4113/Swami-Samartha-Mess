"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowRight, ChevronDown, ChevronRight, CookingPot, Loader2, Moon, ReceiptText,
  Sun, UserPlus, Wallet, Users,
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from "recharts";
import { useToast } from "@/components/ui/Toast";

interface PendingBillItem {
  _id: string;
  billNumber: string;
  customerName: string;
  customerMobile: string;
  billingPeriod: string;
  finalTotal: number;
  amountPaid: number;
  amountDue: number;
  paymentStatus: "pending" | "partially_paid" | "paid";
  createdAt: string;
}

interface Stats {
  totalCustomers: number;
  activeCustomers: number;
  todayMeals: number;
  todayHolidays: number;
  outstandingAmount: number;
  totalAvailableAdvance?: number;
  customersWithAdvance?: { _id: string; name: string; mobile: string; advanceBalance: number }[];
  monthlyRevenue: number;
  weeklyRevenue: number;
  pendingPaymentsCount: number;
  remainingMorning: number;
  remainingNight: number;
  remainingMorningCustomers?: { _id: string; name: string; mobile: string }[];
  remainingNightCustomers?: { _id: string; name: string; mobile: string }[];
}

interface ChartsData {
  revenueTrend: { month: string; revenue: number }[];
  mealsServedTrend: { day: string; meals: number }[];
  customerGrowth: { month: string; customers: number }[];
  paymentStatus: { name: string; value: number }[];
}

const COLORS = ["#33885c", "#efa32e", "#cf512b"]; // Paid, Partial, Pending

export default function OwnerDashboard() {
  const { error } = useToast();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Stats | null>(null);
  const [pendingBills, setPendingBills] = useState<PendingBillItem[]>([]);
  const [charts, setCharts] = useState<ChartsData | null>(null);
  const [showRemainingLunchList, setShowRemainingLunchList] = useState(false);
  const [showRemainingDinnerList, setShowRemainingDinnerList] = useState(false);
  const [showAdvanceCustomersList, setShowAdvanceCustomersList] = useState(false);

  useEffect(() => {
    async function loadDashboardData() {
      try {
        const res = await fetch("/api/owner/dashboard");
        if (!res.ok) {
          throw new Error("Could not load today’s details");
        }
        const data = await res.json();
        setStats(data.stats);
        setPendingBills(data.pendingBills || []);
        setCharts(data.charts);
      } catch (err) {
        error(err instanceof Error ? err.message : "Could not load today’s details");
      } finally {
        setLoading(false);
      }
    }
    loadDashboardData();
  }, [error]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
        <p className="text-sm text-muted-foreground">Loading today’s details...</p>
      </div>
    );
  }

  // Format currency
  const formatINR = (value: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(value);
  };

  if (!stats) return (
    <div className="surface text-center">Couldn’t load today’s details.{" "}
      <button onClick={() => window.location.reload()} className="font-bold text-primary underline">Try again</button>
    </div>
  );

  const shifts = [
    { name: "Lunch", icon: Sun, count: stats.remainingMorning, customers: stats.remainingMorningCustomers,
      expanded: showRemainingLunchList, toggle: setShowRemainingLunchList },
    { name: "Dinner", icon: Moon, count: stats.remainingNight, customers: stats.remainingNightCustomers,
      expanded: showRemainingDinnerList, toggle: setShowRemainingDinnerList },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      <h1 className="page-heading">Today’s hisaab</h1>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <section className="daily-summary">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-bold"><CookingPot size={20} /> Tiffin entries</h2>
            <Link href="/owner/holidays" className="flex items-center gap-1 text-sm font-semibold text-[#ffda8d]">
              {stats.todayHolidays} {stats.todayHolidays === 1 ? "holiday" : "holidays"} <ChevronRight size={16} />
            </Link>
          </div>
          <p className="my-4 flex items-baseline gap-2 text-sm">
            <strong className="text-4xl tracking-tight">{stats.todayMeals}</strong> customers with entries
          </p>
          <Link href="/owner/meals" className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#fff6e5] px-4 text-sm font-bold text-[#164735] hover:bg-white">
            Enter tiffins <ArrowRight size={17} />
          </Link>
        </section>

        <section className="surface">
          <h2 className="mb-2 font-bold">Pending entries</h2>
          {shifts.map(({name, icon: Icon, count, customers, expanded, toggle}) => (
            <div key={name} className="border-t border-border">
              <button type="button" aria-expanded={expanded} disabled={!customers?.length} onClick={() => toggle(!expanded)}
                className="flex min-h-13 w-full items-center gap-3 text-sm font-semibold enabled:hover:text-primary disabled:cursor-default">
                <Icon size={20} className={name === "Lunch" ? "text-amber-600" : "text-leaf"} />
                {name} <strong className="ml-auto text-xl">{count}</strong>
                <ChevronDown size={18} className={`${expanded ? "rotate-180" : ""} ${!customers?.length ? "invisible" : ""}`} />
              </button>
              {expanded && customers && (
                <ul className="mb-3 max-h-52 divide-y divide-border overflow-auto rounded-xl bg-muted/50 px-3">
                  {customers.map(c => (
                    <li key={c._id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                      <span className="font-semibold">{c.name}</span>
                      <a href={`tel:${c.mobile}`} className="text-leaf hover:underline">{c.mobile}</a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      </div>

      <nav aria-label="Daily work" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
        {[
          { href: "/owner/customers?action=add", label: "Add customer", icon: UserPlus },
          { href: "/owner/billing", label: "Make bills", icon: ReceiptText },
          { href: "/owner/payments", label: "Add payment", icon: Wallet },
          { href: "/owner/customers", label: "Customers", icon: Users },
        ].map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href}
            className="flex min-h-14 items-center justify-center gap-2 rounded-xl border border-border bg-card px-1 text-[13px] font-bold hover:border-primary/50 hover:bg-accent sm:min-h-16 sm:text-sm">
            <Icon size={18} className="text-primary" /> {label}
          </Link>
        ))}
      </nav>

      <section className="surface">
        <div className="grid gap-3 sm:grid-cols-3 sm:gap-6">
          <Link href="/owner/customers" className="flex flex-wrap items-baseline justify-between gap-1 sm:block">
            <h2 className="text-sm font-semibold text-muted-foreground">Customers</h2>
            <p className="flex flex-wrap items-baseline gap-2 text-sm text-leaf"><strong className="text-xl sm:text-2xl">{stats.totalCustomers}</strong> {stats.activeCustomers} active</p>
          </Link>
          <div className="flex flex-wrap items-baseline justify-between gap-1 sm:block">
            <h2 className="text-sm font-semibold text-muted-foreground">Billed this month</h2>
            <p className="text-right text-sm sm:text-left"><strong className="block text-xl sm:text-2xl">{formatINR(stats.monthlyRevenue || 0)}</strong> {formatINR(stats.weeklyRevenue || 0)} this week</p>
          </div>
          <button type="button" aria-expanded={showAdvanceCustomersList} onClick={() => setShowAdvanceCustomersList(!showAdvanceCustomersList)}
            disabled={!stats.customersWithAdvance?.length}
            className="flex flex-wrap items-baseline justify-between gap-1 text-left enabled:hover:text-primary disabled:cursor-default sm:block">
            <span className="block text-sm font-semibold text-muted-foreground">Advance balance</span>
            <span className="flex items-center gap-2 text-xl font-bold sm:text-2xl">
              {formatINR(stats.totalAvailableAdvance || 0)}
              {!!stats.customersWithAdvance?.length && <ChevronDown size={18} className={showAdvanceCustomersList ? "rotate-180" : ""} />}
            </span>
          </button>
        </div>
        {showAdvanceCustomersList && !!stats.customersWithAdvance?.length && (
          <ul className="mt-4 max-h-52 divide-y divide-border overflow-y-auto border-t border-border">
            {stats.customersWithAdvance.map(c => (
              <li key={c._id} className="flex justify-between gap-2 py-3 text-sm"><span>{c.name}</span><strong>₹{c.advanceBalance}</strong></li>
            ))}
          </ul>
        )}
      </section>

      <section className="surface">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
          <h2 className="text-lg font-bold">Pending bills</h2>
          <span className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-foreground">
            Total baki <strong className="ml-1">{formatINR(stats.outstandingAmount || 0)}</strong>
          </span>
        </div>
        {!pendingBills.length && <p className="border-t border-border pt-4 text-sm text-muted-foreground">All bills are paid.</p>}
        <ul>
          {pendingBills.slice(0, 10).map(b => (
            <li key={b._id} className="border-t border-border">
              <Link href={`/owner/billing/${b._id}`} className="group grid gap-2 py-4 text-sm hover:bg-muted/30 sm:grid-cols-[1fr_1fr_auto] sm:items-center sm:gap-4">
                <div>
                  <p className="wrap-anywhere text-base font-bold group-hover:text-primary">{b.customerName}</p>
                  <p className="mt-0.5 wrap-anywhere text-xs text-muted-foreground">{b.billNumber} · {b.billingPeriod}</p>
                </div>
                <p className="text-sm text-muted-foreground"><span className="font-semibold capitalize text-foreground">{b.paymentStatus.replace("_", " ")}</span> · ₹{b.amountPaid} of ₹{b.finalTotal} paid</p>
                <div className="flex items-center justify-between gap-3">
                  <strong className="text-base text-primary">₹{b.amountDue} due</strong>
                  <span className="flex items-center gap-1 font-bold text-leaf">View bill <ChevronRight size={17} /></span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/owner/billing" className="inline-flex min-h-10 items-center gap-1 text-sm font-bold text-primary hover:underline">All bills <ArrowRight size={16} /></Link>
      </section>

      {/* Recharts Analytics Charts */}
      {charts && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Revenue Trend Area Chart */}
          <div className="lg:col-span-8 surface flex flex-col gap-4">
            <div>
              <h4 className="font-bold text-sm">Monthly Bill Totals</h4>
              <span className="text-xs text-muted-foreground">Bills for the last 6 months</span>
            </div>
            <div className="h-56 w-full sm:h-80">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={charts.revenueTrend}>
                  <defs>
                    <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#d4511b" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#d4511b" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke="var(--color-muted-foreground)" />
                  <YAxis tick={{ fontSize: 11 }} stroke="var(--color-muted-foreground)" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      fontSize: 12,
                    }}
                  />
                  <Area type="monotone" dataKey="revenue" stroke="#d4511b" strokeWidth={2} fillOpacity={1} fill="url(#colorRevenue)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Payment Status Pie Chart */}
          <div className="lg:col-span-4 surface flex flex-col justify-between gap-4">
            <div>
              <h4 className="font-bold text-sm">Bill Payments</h4>
              <span className="text-xs text-muted-foreground">Paid, part-paid and unpaid bills</span>
            </div>
            <div className="h-60 w-full flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.paymentStatus.filter(d => d.value > 0)}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={75}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {charts.paymentStatus.filter(d => d.value > 0).map(entry => (
                      <Cell key={entry.name} fill={COLORS[charts.paymentStatus.indexOf(entry) % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-col gap-2 mt-2">
              {charts.paymentStatus.map((entry, index) => (
                <div key={entry.name} className="flex items-center justify-between text-xs font-semibold">
                  <div className="flex items-center gap-2">
                    <div className="h-3 w-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                    <span className="text-muted-foreground">{entry.name}</span>
                  </div>
                  <span>{entry.value} bills</span>
                </div>
              ))}
            </div>
          </div>

          {/* Meals Served Bar Chart */}
          <div className="lg:col-span-6 surface flex flex-col gap-4">
            <div>
              <h4 className="font-bold text-sm">Tiffins Served (Last 7 Days)</h4>
              <span className="text-xs text-muted-foreground">Tiffins per day</span>
            </div>
            <div className="h-56 w-full sm:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.mealsServedTrend}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="var(--color-muted-foreground)" />
                  <YAxis tick={{ fontSize: 11 }} stroke="var(--color-muted-foreground)" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="meals" fill="#358564" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Customer growth Line Chart */}
          <div className="lg:col-span-6 surface flex flex-col gap-4">
            <div>
              <h4 className="font-bold text-sm">Customer Count</h4>
              <span className="text-xs text-muted-foreground">Total customers each month</span>
            </div>
            <div className="h-56 w-full sm:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={charts.customerGrowth}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke="var(--color-muted-foreground)" />
                  <YAxis tick={{ fontSize: 11 }} stroke="var(--color-muted-foreground)" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      fontSize: 12,
                    }}
                  />
                  <Line type="monotone" dataKey="customers" stroke="#358564" strokeWidth={2} dot={{ strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
