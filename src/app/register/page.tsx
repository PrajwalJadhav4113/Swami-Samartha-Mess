"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { AuthFrame } from "@/components/AuthFrame";
import { PasswordField } from "@/components/PasswordField";
import { User, Phone, MapPin, Mail, ArrowRight, Loader2, Check } from "lucide-react";
import Link from "next/link";

export default function RegisterPage() {
  const router = useRouter();
  const { success, error } = useToast();

  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [dietPreference, setDietPreference] = useState<"veg" | "both">("both");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !mobile || !address || !password) {
      error("Please fill in all required fields");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, mobile, address, email, password, dietPreference }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Registration failed");
      }

      success("Your details are saved. Please wait for the mess owner to approve your account.", "Registration Successful");
      router.push("/login?role=customer");
    } catch (err) {
      error(err instanceof Error ? err.message : "Something went wrong during registration");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame wide>
      <h1 className="page-heading text-center">Join the mess</h1>
      <p className="mt-2 text-center text-sm text-muted-foreground">You can log in once the mess owner approves your account.</p>
      <form onSubmit={handleSubmit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="form-label" htmlFor="name">Full name *</label>
          <div className="relative">
            <User size={18} className="field-icon" />
            <input id="name" autoComplete="name" required value={name} onChange={e => setName(e.target.value)}
              placeholder="e.g. Rahul Sharma" className="form-input" />
          </div>
        </div>
        <div>
          <label className="form-label" htmlFor="mobile">Mobile number for login *</label>
          <div className="relative">
            <Phone size={18} className="field-icon" />
            <input id="mobile" type="tel" autoComplete="tel-national" required value={mobile}
              onChange={e => setMobile(e.target.value)} placeholder="10-digit mobile number" className="form-input" />
          </div>
        </div>
        <div className="sm:col-span-2">
          <label className="form-label" htmlFor="address">Address *</label>
          <div className="relative">
            <MapPin size={18} className="field-icon" />
            <textarea id="address" required rows={2} autoComplete="street-address" value={address}
              onChange={e => setAddress(e.target.value)} placeholder="House number, street, landmark and area" className="form-input" />
          </div>
        </div>
        <fieldset className="sm:col-span-2">
          <legend className="form-label">Food preference *</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["veg", "both"] as const).map(option => (
              <button key={option} type="button" aria-pressed={dietPreference === option} onClick={() => setDietPreference(option)}
                className="flex min-h-12 items-center justify-center gap-1 rounded-xl border border-input px-1 text-sm font-semibold aria-pressed:border-leaf aria-pressed:bg-leaf/10 aria-pressed:text-leaf">
                {dietPreference === option && <Check size={16} />}
                {option === "veg" ? "Veg only" : "Veg & non-veg"}
              </button>
            ))}
          </div>
        </fieldset>
        <div>
          <label className="form-label" htmlFor="email">Email (optional)</label>
          <div className="relative">
            <Mail size={18} className="field-icon" />
            <input id="email" name="reg_email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)}
              placeholder="rahul@example.com" className="form-input" />
          </div>
        </div>
        <PasswordField value={password} onChange={setPassword} create />
        <button type="submit" disabled={loading} className="action mt-1 sm:col-span-2">
          {loading ? <><Loader2 className="animate-spin" size={18} /> Registering…</> : <>Register <ArrowRight size={18} /></>}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-muted-foreground">Already registered?{" "}
        <Link href="/login?role=customer" className="font-bold text-primary hover:underline">Log in</Link>
      </p>
    </AuthFrame>
  );
}
