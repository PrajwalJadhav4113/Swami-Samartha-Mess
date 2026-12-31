"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type ReactNode } from "react";
import {
  BookOpen, CalendarDays, ChartColumn, CookingPot, House, LogOut, Menu, ReceiptText,
  Settings, Store, CalendarOff, UserRound, Users, Wallet, X,
} from "lucide-react";
import { useBusinessSettings } from "@/lib/useBusinessSettings";
import { Brand } from "./Brand";
import { ThemeButton } from "./ThemeButton";

const navigation = {
  owner: [
    { label: "Home", href: "/owner/dashboard", icon: House },
    { label: "Daily entry", href: "/owner/meals", icon: CookingPot },
    { label: "Customers", href: "/owner/customers", icon: Users },
    { label: "Bills", href: "/owner/billing", icon: ReceiptText },
    { label: "Payments", href: "/owner/payments", icon: Wallet },
    { label: "Menu & rates", href: "/owner/menu", icon: BookOpen },
    { label: "Holidays", href: "/owner/holidays", icon: CalendarDays },
    { label: "Close mess", href: "/owner/mess-closure", icon: CalendarOff },
    { label: "Reports", href: "/owner/reports", icon: ChartColumn },
    { label: "Settings", href: "/owner/settings", icon: Settings },
  ],
  customer: [
    { label: "Home", href: "/customer/dashboard", icon: House },
    { label: "Tiffins", href: "/customer/meals", icon: CalendarDays },
    { label: "My bills", href: "/customer/bills", icon: ReceiptText },
    { label: "Payments", href: "/customer/payments", icon: Wallet },
    { label: "My settings", href: "/customer/profile", icon: Settings },
  ],
};

type ShellProps = {
  role: keyof typeof navigation;
  user: { name: string; username: string; pricingType?: string } | null;
  onLogout: () => void;
  notifications?: ReactNode;
  children: ReactNode;
};

export function MessShell({ role, user, onLogout, notifications, children }: ShellProps) {
  const pathname = usePathname();
  const { data: settings } = useBusinessSettings();
  const drawer = useRef<HTMLDialogElement>(null);
  const items = navigation[role];
  const active = items.find(item => pathname === item.href || pathname.startsWith(item.href + "/"));
  const roleName = role === "owner" ? "Mess owner" : "Customer";
  const account = (
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent font-bold text-primary">
        {user?.name?.[0]?.toUpperCase() || <UserRound size={18} />}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-bold">{user?.name}</p>
        <p className="truncate text-xs text-muted-foreground">
          {user?.pricingType === "special" ? "Special customer" : roleName} · @{user?.username}
        </p>
      </div>
    </div>
  );
  const links = items.map(({ href, icon: Icon, label }) => (
    <Link key={href} href={href} onClick={() => drawer.current?.close()}
      aria-current={active?.href === href ? "page" : undefined}
      className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-muted aria-[current=page]:bg-[#174b38] aria-[current=page]:text-white lg:gap-3 lg:text-[15px]">
      <Icon size={19} className="shrink-0" /> {label}
    </Link>
  ));
  const logout = (
    <button type="button" onClick={() => { drawer.current?.close(); onLogout(); }}
      className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-bold text-destructive hover:bg-destructive/10 dark:text-rose-400">
      <LogOut size={18} /> Log out
    </button>
  );

  return (
    <div className="min-h-dvh lg:flex print:block">
      <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r border-border bg-card lg:flex xl:w-64">
        <Link href={items[0].href} aria-label={roleName + " home"} className="flex min-h-22 items-center justify-center border-b border-border px-3">
          <Brand mess={settings} />
        </Link>
        <nav aria-label="Main menu" className="space-y-1 px-3 py-4">{links}</nav>
        <div className="mt-auto space-y-3 border-t border-border p-4">{account}{logout}</div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-30 flex min-h-16 items-center justify-between gap-2 border-b border-border bg-card px-3 sm:px-6 lg:min-h-18 lg:px-8">
          <Link href={items[0].href} aria-label={roleName + " home"} className="inline-flex min-w-0 lg:hidden"><Brand mess={settings} /></Link>
          <div className="hidden items-center gap-3 text-sm font-semibold text-muted-foreground lg:flex">
            {role === "owner" ? <Store size={18} /> : <UserRound size={18} />}
            {roleName} <span aria-hidden="true">/</span> <span className="text-foreground">{active?.label}</span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-3">
            {role === "owner" && <div className="hidden items-center gap-5 text-sm font-bold lg:flex">
              <Link href="/owner/meals" className="text-primary hover:underline">+ Enter tiffins</Link>
              <Link href="/owner/billing" className="mr-3 hover:underline">Make bills</Link>
            </div>}
            {notifications}
            <ThemeButton />
          </div>
        </header>
        <main className="mess-content mx-auto w-full max-w-7xl px-3.5 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-7 lg:p-8 print:p-0">
          {children}
        </main>
      </div>

      <nav aria-label="Quick links" className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-card px-1 pb-[env(safe-area-inset-bottom)] text-[11px] font-bold text-muted-foreground shadow-[0_-4px_18px_#38220908] min-[370px]:text-xs lg:hidden">
        {items.slice(0, 4).map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={href === active?.href ? "page" : undefined}
            className="group flex min-h-16 flex-col items-center justify-center gap-0.5 aria-[current=page]:text-primary">
            <span className="rounded-2xl px-3 py-1 group-aria-[current=page]:bg-accent"><Icon size={21} /></span>
            {label}
          </Link>
        ))}
        <button type="button" aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}
          className={`flex min-h-16 flex-col items-center justify-center gap-0.5 ${items.slice(4).some(item => item.href === active?.href) ? "text-primary" : ""}`}>
          <span className="py-1"><Menu size={21} /></span> More
        </button>
      </nav>
      <dialog ref={drawer} aria-label="All options" onClick={e => { if (e.target === e.currentTarget) drawer.current?.close(); }}
        className="fixed inset-x-0 top-auto bottom-0 m-auto max-h-[90dvh] w-full max-w-lg rounded-t-3xl bg-card text-foreground backdrop:bg-black/45">
        <div className="space-y-4 px-3 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-3 px-2">
            {account}
            <button type="button" aria-label="Close menu" className="round-action" onClick={() => drawer.current?.close()}><X size={20} /></button>
          </div>
          <nav aria-label="All options" className="grid grid-cols-2 gap-1 border-y border-border py-3">{links}</nav>
          {logout}
        </div>
      </dialog>
    </div>
  );
}
