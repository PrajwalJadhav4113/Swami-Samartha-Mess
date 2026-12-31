"use client";

import { useState, useEffect, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { MessShell } from "@/components/MessShell";
import { Bell, CheckCheck, Loader2 } from "lucide-react";

export default function CustomerLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { success, error } = useToast();

  const [loading, setLoading] = useState(true);
  const [customerInfo, setCustomerInfo] = useState<{
    name: string;
    username: string;
    pricingType: "standard" | "special";
  } | null>(null);

  // Notification states
  const [notifications, setNotifications] = useState<Array<{
    _id: string; title: string; message: string; link?: string; createdAt: string; read: boolean;
  }>>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);

  const fetchNotifications = async () => {
    try {
      const res = await fetch("/api/customer/notifications");
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch (err) {
      console.error("Error fetching notifications:", err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await fetch("/api/customer/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (err) {
      console.error("Error marking notifications as read:", err);
    }
  };

  useEffect(() => {
    async function checkAuth() {
      try {
        // 1. Verify customer session
        const authRes = await fetch("/api/auth/me");
        const authData = await authRes.json();

        if (!authRes.ok || !authData.authenticated || authData.user.role !== "customer") {
          router.push("/login?role=customer");
          return;
        }

        setCustomerInfo(authData.user);
        fetchNotifications();

      } catch (err) {
        console.error("Customer Home Init error:", err);
      } finally {
        setLoading(false);
      }
    }

    checkAuth();
  }, [router]);

  const handleLogout = async () => {
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (res.ok) {
        success("Logged out successfully");
        router.push("/login?role=customer");
      } else {
        throw new Error("Logout failed");
      }
    } catch (err) {
      error(err instanceof Error ? err.message : "Failed to log out");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-background">
        <Loader2 className="h-10 w-10 text-primary animate-spin" />
        <p className="text-sm font-medium text-muted-foreground">Checking login...</p>
      </div>
    );
  }

  const notificationsButton = (
    <div className="relative" onKeyDown={event => { if (event.key === "Escape") setShowNotifDropdown(false); }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setShowNotifDropdown(false); }}>
      <button
        onClick={() => setShowNotifDropdown(!showNotifDropdown)}
        className="round-action relative"
        aria-label="Notifications" aria-expanded={showNotifDropdown}
      >
        <Bell className="h-4.5 w-4.5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 h-4 w-4 bg-rose-500 text-white font-black text-[10px] rounded-full flex items-center justify-center animate-pulse">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {showNotifDropdown && (
        <div className="absolute -right-12 mt-2 w-[min(24rem,calc(100vw-1.5rem))] sm:right-0 bg-card border border-border rounded-2xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
          <div className="p-3 border-b border-border flex flex-wrap items-center gap-2 justify-between bg-muted/30">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-primary" />
              <span className="font-bold text-xs text-foreground">Notifications</span>
              {unreadCount > 0 && (
                <span className="text-[10px] bg-primary text-white px-2 py-0.5 rounded-full font-extrabold">
                  {unreadCount} unread
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="text-xs text-primary hover:underline font-bold flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="h-3 w-3" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-border">
            {notifications.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">No notifications yet.</p>
            ) : (
              notifications.map((n) => (
                <Link
                  key={n._id}
                  href={n.link || "/customer/bills"}
                  onClick={() => setShowNotifDropdown(false)}
                  className={`block p-3.5 transition hover:bg-muted/30 ${
                    !n.read ? "bg-primary/5" : ""
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <span className="font-bold text-sm text-foreground block">{n.title}</span>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(n.createdAt).toLocaleDateString("en-IN", { month: "short", day: "numeric" })}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground mt-1 leading-snug">{n.message}</p>
                </Link>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <MessShell role="customer" user={customerInfo} onLogout={handleLogout} notifications={notificationsButton}>
      {children}
    </MessShell>
  );
}
