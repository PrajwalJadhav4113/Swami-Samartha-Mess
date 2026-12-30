"use client";

import { useState, useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { MessShell } from "@/components/MessShell";
import { Loader2 } from "lucide-react";

export default function OwnerLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { success, error } = useToast();

  const [loading, setLoading] = useState(true);
  const [ownerInfo, setOwnerInfo] = useState<{ name: string; username: string } | null>(null);

  // Fetch session on mount
  useEffect(() => {
    async function checkAuthAndLoadSettings() {
      try {
        // 1. Check owner session
        const authRes = await fetch("/api/auth/me");
        const authData = await authRes.json();

        if (!authRes.ok || !authData.authenticated || authData.user.role !== "owner") {
          router.push("/login?role=owner");
          return;
        }

        setOwnerInfo(authData.user);

      } catch (err) {
        console.error("Owner Layout Init error:", err);
      } finally {
        setLoading(false);
      }
    }

    checkAuthAndLoadSettings();
  }, [router]);

  const handleLogout = async () => {
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (res.ok) {
        success("Logged out successfully");
        router.push("/login?role=owner");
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

  return (
    <MessShell role="owner" user={ownerInfo} onLogout={handleLogout}>
      {children}
    </MessShell>
  );
}
