"use client";

import React, { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { ArrowRight, UserRound, Store, Loader2 } from "lucide-react";
import Link from "next/link";
import { AuthFrame } from "@/components/AuthFrame";
import { PasswordField } from "@/components/PasswordField";

function LoginForm() {
  const searchParams = useSearchParams();
  const { success, error } = useToast();
  
  const [selection, setSelection] = useState<{ query: string; role: "owner" | "customer" }>();
  const query = searchParams.toString();
  const role = selection?.query === query ? selection.role
    : searchParams.get("role") === "customer" ? "customer" : "owner";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      error("Please enter both username and password");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, role }),
      });

      const responseText = await response.text();
      let data: { error?: string; user?: { name: string } };
      try {
        data = JSON.parse(responseText);
      } catch {
        const contentType = response.headers.get("content-type") || "";
        if (contentType.includes("text/html") || responseText.trimStart().startsWith("<!DOCTYPE")) {
          throw new Error(
            `The server returned a webpage instead of a login response (HTTP ${response.status}). Check the development server terminal for an API route error.`
          );
        }
        throw new Error(`The server returned an invalid login response (HTTP ${response.status}).`);
      }

      if (!response.ok) {
        throw new Error(data.error || "Login failed");
      }

      if (!data.user) {
        throw new Error("Could not log in. Please try again.");
      }

      success(`Welcome back, ${data.user.name}!`, "Login Successful");
      
      // Determine redirection URL
      const redirectPath = searchParams.get("redirect");
      if (redirectPath) {
        window.location.href = redirectPath;
      } else {
        window.location.href = role === "owner" ? "/owner/dashboard" : "/customer/dashboard";
      }
    } catch (err) {
      error(err instanceof Error ? err.message : "Something went wrong during login");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <h1 className="page-heading text-center">Log in</h1>
      <div className="mt-6 mb-5 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {(["customer", "owner"] as const).map(option => (
          <button key={option} type="button" aria-pressed={role === option} onClick={() => setSelection({ query, role: option })}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-lg text-sm font-bold text-muted-foreground transition-colors aria-pressed:bg-card aria-pressed:text-leaf aria-pressed:shadow-sm">
            {option === "customer" ? <><UserRound size={17} /> Customer</> : <><Store size={17} /> Mess owner</>}
          </button>
        ))}
      </div>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="username" className="form-label">{role === "owner" ? "Owner username" : "Mobile number or username"}</label>
          <div className="relative">
            <UserRound size={18} className="field-icon" />
            <input id="username" type="text" name="login_username" autoComplete="username" autoCapitalize="none"
              value={username} onChange={e => setUsername(e.target.value)} className="form-input"
              placeholder={role === "owner" ? "Enter username" : "Enter mobile number or username"} />
          </div>
        </div>
        <PasswordField value={password} onChange={setPassword} />
        <button type="submit" disabled={loading} className="action w-full">
          {loading ? <><Loader2 size={18} className="animate-spin" /> Logging in…</> : <>Log in <ArrowRight size={18} /></>}
        </button>
      </form>
      {role === "customer" && (
        <p className="mt-5 text-center text-sm text-muted-foreground">New customer?{" "}
          <Link href="/register" className="font-bold text-primary hover:underline">Register here</Link>
        </p>
      )}
    </>
  );
}

export default function LoginPage() {
  return (
    <AuthFrame>
      <Suspense fallback={<p className="text-center" role="status">Loading login form…</p>}>
        <LoginForm />
      </Suspense>
    </AuthFrame>
  );
}
