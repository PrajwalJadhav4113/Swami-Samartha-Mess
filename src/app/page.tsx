"use client";

import Link from "next/link";
import { useTheme } from "@/components/ui/ThemeProvider";
import { UtensilsCrossed, Phone, MapPin, Award, Calendar, CreditCard, ChevronRight, Moon, Sun, ArrowRight, ArrowDown } from "lucide-react";
import useSWR from "swr";
import { MessLogo } from "@/components/MessLogo";
import { useBusinessSettings } from "@/lib/useBusinessSettings";

type Rate = { name: string; category: string; price: number };

function RateList({ items }: { items: Rate[] }) {
  return (
    <dl className="divide-y divide-border">
      {items.map(({ name, price }) => (
        <div key={name} className="flex items-baseline justify-between gap-4 py-3">
          <dt className="break-words font-medium">{name}</dt>
          <dd className="font-bold tabular-nums">₹{price.toLocaleString("en-IN")}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { data: mess, isLoading: loadingMess } = useBusinessSettings(true);
  const { data: rates = [], isLoading, error, mutate } = useSWR<Rate[]>("/api/owner/menu?view=rates", async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Could not load rates");
    return response.json();
  });
  const tiffins = rates.filter(item => item.category === "Tiffin");
  const extras = rates.filter(item => item.category !== "Tiffin");
  const startingRate = tiffins.length ? Math.min(...tiffins.map(item => item.price)) : null;
  const phone = mess?.contactNumber?.replace(/[^+\d]/g, "");
  const name = mess?.messName || "Tiffin & Mess";

  return (
    <div className="relative min-h-screen overflow-hidden flex flex-col justify-between bg-background text-foreground transition-colors duration-300">
      {/* Background soft lighting blobs */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-primary/10 blur-[130px] pointer-events-none" />
      <div className="absolute bottom-[-15%] right-[-15%] w-[50%] h-[50%] rounded-full bg-amber-500/10 blur-[130px] pointer-events-none" />

      {/* Header / Navbar */}
      <header className="sticky top-0 z-40 w-full bg-background/70 backdrop-blur-md border-b border-border transition-colors duration-300">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <MessLogo mess={mess} className="h-16 w-48 max-w-[65%] text-xl" />

          <div className="flex items-center gap-4">
            <button
              onClick={toggleTheme}
              className="p-2.5 rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted transition duration-200 cursor-pointer"
              aria-label="Switch light or dark mode"
            >
              {theme === "light" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-grow flex items-center justify-center py-20 px-6 max-w-7xl mx-auto w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 items-center w-full">
          {/* Hero Left Content */}
          <div className="lg:col-span-6 flex flex-col items-start gap-8">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-bold border border-primary/20 animate-fade-in">
              <Award className="h-4 w-4" />
              <span>Daily Tiffin & Bills</span>
            </div>
            
            <div className="space-y-4">
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.08] text-balance">
                Keep your <span className="bg-gradient-to-r from-primary to-amber-500 bg-clip-text text-transparent">Mess Hisaab</span> in one place.
              </h1>
              <p className="text-lg text-muted-foreground font-medium leading-relaxed max-w-xl">
                Enter lunch, dinner and extra items each day. Mark holidays, make bills and check who has paid.
              </p>
            </div>

            {/* Quick CTAs */}
            <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto">
              <Link
                href="/login?role=owner"
                className="group inline-flex items-center justify-center gap-2 bg-primary hover:bg-primary/95 text-white font-bold px-8 py-4 rounded-2xl hover-lift shadow-lg shadow-primary/20 transition-all duration-200"
              >
                <span>Owner Login</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link
                href="/login?role=customer"
                className="inline-flex items-center justify-center gap-2 border border-border bg-card hover:bg-muted font-bold px-8 py-4 rounded-2xl hover-lift transition-all duration-200"
              >
                <span>Customer Login</span>
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>

            <a href="#mess-details" className="inline-flex items-center gap-2 font-semibold hover:underline underline-offset-4">
              See rates and contact details <ArrowDown className="size-4 text-primary" />
            </a>
          </div>

          {/* Hero Right Visual Column */}
          <div className="lg:col-span-6 relative w-full flex items-center justify-center">
            {/* Background glowing decorations */}
            <div className="absolute inset-0 bg-gradient-to-tr from-primary to-amber-500 blur-3xl opacity-15 rounded-full pointer-events-none" />
            
            {/* Visual Container */}
            <div className="relative w-full max-w-lg aspect-square bg-card border border-border rounded-[32px] overflow-hidden shadow-2xl p-4 flex flex-col justify-between hover-lift group transition-all duration-300">
              
              {/* Premium Image Header */}
              <div className="relative flex-grow rounded-2xl overflow-hidden mb-4 border border-border/40 shadow-inner">
                <img 
                  src="/hero_thali.jpg" 
                  alt="Delicious Indian Home Cooked Meal Thali" 
                  className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-500"
                />
                
                {/* Floating Badges */}
                <span className="absolute top-4 left-4 text-xs font-extrabold px-3 py-1.5 rounded-xl bg-background/90 backdrop-blur-md border border-border text-foreground shadow flex items-center gap-1.5">
                  <UtensilsCrossed className="h-3.5 w-3.5 text-primary" />
                  <span>Fresh Home Food</span>
                </span>
                
              </div>

              <div className="space-y-4 px-2">
                <div className="flex justify-between gap-4 items-center">
                  <h3 className="font-extrabold text-lg text-foreground">{name}</h3>
                  {startingRate !== null && (
                    <div className="text-right shrink-0">
                      <span className="text-[10px] text-muted-foreground block font-bold uppercase tracking-wider">Tiffins from</span>
                      <span className="text-xl font-black text-primary">₹{startingRate.toLocaleString("en-IN")}</span>
                    </div>
                  )}
                </div>

                <div className="flex justify-between items-center border-t border-border pt-4 text-xs text-muted-foreground font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-primary" />
                    <span>Daily tiffin entry</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <CreditCard className="h-4 w-4 text-primary" />
                    <span>UPI, Cash, Bank</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <section id="mess-details" className="relative scroll-mt-20 border-t border-border bg-muted/30 px-6 py-14 sm:py-20">
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[2fr_3fr] lg:gap-16">
          <div>
            <h2 className="text-3xl font-black tracking-tight">Contact Us</h2>
            <p className="mt-2 text-lg font-semibold text-muted-foreground">{name}</p>
            <div className="mt-7 flex gap-4">
              <Phone className="mt-1 size-5 shrink-0 text-primary" />
              <div>
                <h3 className="text-sm font-semibold text-muted-foreground">Phone Number</h3>
                {phone ? (
                  <a className="mt-1 block text-xl font-bold hover:underline" href={`tel:${phone}`}>
                    {mess?.contactNumber.replace(/^(\d{5})(\d{5})$/, "$1 $2")}
                  </a>
                ) : <p>{loadingMess ? "Loading…" : "Phone number unavailable"}</p>}
              </div>
            </div>
            <div className="mt-6 flex gap-4">
              <MapPin className="mt-1 size-5 shrink-0 text-primary" />
              <div>
                <h3 className="text-sm font-semibold text-muted-foreground">Mess Address</h3>
                <address className="mt-1 whitespace-pre-line break-words text-lg font-semibold not-italic">
                  {mess?.address || (loadingMess ? "Loading…" : "Address unavailable")}
                </address>
                {mess?.address && (
                  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mess.address)}`}
                    target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-bold hover:underline">
                    Open in Google Maps <ArrowRight className="size-4 text-primary" />
                  </a>
                )}
              </div>
            </div>
          </div>
          <div className="rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
            <h2 className="text-2xl font-extrabold tracking-tight">Mess Rates</h2>
            {isLoading ? <p className="mt-4">Loading rates…</p> : error ? (
              <p className="mt-4">Could not load rates. <button className="underline" onClick={() => mutate()}>Try again</button></p>
            ) : rates.length === 0 ? <p className="mt-4">Please contact the mess for rates.</p> : (
              <div className={`mt-5 grid gap-6 ${tiffins.length && extras.length ? "sm:grid-cols-2 sm:gap-10" : ""}`}>
                {tiffins.length > 0 && <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Tiffins</h3>
                  <RateList items={tiffins} />
                </div>}
                {extras.length > 0 && <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Extra Items</h3>
                  <RateList items={extras} />
                </div>}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-8 text-center text-xs text-muted-foreground bg-background transition-colors duration-300">
        <p className="font-medium">&copy; {new Date().getFullYear()} {name}</p>
      </footer>
    </div>
  );
}
