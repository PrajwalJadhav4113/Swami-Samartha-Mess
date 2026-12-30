"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChefHat, ChevronDown, MapPin, Phone, ReceiptText, Store, UserRound, Utensils, Wallet } from "lucide-react";
import useSWR from "swr";
import { Brand, Flower } from "@/components/Brand";
import { ThemeButton } from "@/components/ThemeButton";
import { useBusinessSettings } from "@/lib/useBusinessSettings";
import styles from "./home.module.css";

type Rate = { name: string; category: string; price: number };

function RateList({ items }: { items: Rate[] }) {
  return (
    <dl className="divide-y divide-border">
      {items.map(({ name, price }) => (
        <div key={name} className="flex items-baseline justify-between gap-4 py-3">
          <dt className="wrap-anywhere font-medium">{name}</dt>
          <dd className="font-bold text-leaf tabular-nums">₹{price.toLocaleString("en-IN")}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function LandingPage() {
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
  const name = mess?.messName || "Swami Samarth Mess";


  return (
    <div id="home" className={styles.home}>
      <header className="border-b border-border">
        <div className={`${styles.wrap} flex min-h-18 items-center justify-between gap-3 py-2 md:min-h-21`}>
          <Link href="/" className="inline-flex min-w-0" aria-label={name}><Brand mess={mess} /></Link>
          <nav aria-label="Main" className="hidden items-center gap-10 text-[15px] font-semibold md:flex">
            <a href="#home" className={styles.current}>Home</a>
            <a href="#rates" className="hover:text-primary">Menu &amp; rates</a>
            <a href="#contact" className="hover:text-primary">Contact</a>
          </nav>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <ThemeButton />
            <a className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full bg-[#164936] px-3 font-bold text-white transition-colors hover:bg-[#246349] sm:px-5 dark:bg-leaf dark:text-background"
              href={phone ? `tel:${phone}` : "#contact"} aria-label={phone ? "Call mess" : "Contact mess"}>
              <Phone size={17} /><span className="hidden sm:inline">{phone ? "Call mess" : "Contact us"}</span>
            </a>
          </div>
        </div>
      </header>

      <main>
        <section className={`${styles.wrap} ${styles.hero}`}>
          <div className={styles.intro}>
            <div className={styles.welcome}>
              <Flower className="size-5" /> Namaste <span lang="hi">नमस्ते</span>
            </div>
            <h1>Daily tiffin.<br />
              <em>Easy hisaab.
                <svg viewBox="0 0 250 19" aria-hidden="true">
                  <path d="M3 14Q88 -6 239 6Q256 9 244 11Q112 5 5 18Q-3 19 3 14" fill="currentColor" />
                </svg>
              </em>
            </h1>
            <p>Keep track of lunch, dinner, monthly bills and payments in one place.</p>
            <div className={styles.actions}>
              <Link href="/login?role=customer" className="action">
                <UserRound size={20} /> Customer login <ArrowRight size={17} className="hidden sm:block" />
              </Link>
              <Link href="/login?role=owner" className="action border border-leaf bg-transparent text-leaf hover:bg-leaf/5">
                <Store size={20} /> Owner login
              </Link>
            </div>
            <div className="mt-4 text-sm text-muted-foreground sm:mt-5 sm:text-[15px]">
              New customer? <Link href="/register" className="inline-flex min-h-9 items-center gap-1 font-bold text-primary hover:underline">Register here <ArrowUpRight size={16} /></Link>
            </div>
          </div>

          <div className={styles.dish}>
            <Image src="/thali.webp" alt="Indian thali with chapatis, rice, dal, sabzi, paneer and raita"
              width={1254} height={1254} preload sizes="(min-width: 1280px) 495px, (min-width: 800px) 39vw, 70vw" />
            <svg className={styles.sprig} viewBox="0 0 100 112" fill="currentColor" aria-hidden="true">
              <path d="M10 105Q31 45 90 11" stroke="currentColor" strokeWidth="3" fill="none" />
              <path d="M65 28Q65 8 97 4Q93 25 65 28M50 41Q34 20 58 1Q63 22 50 41M49 42Q72 20 95 35Q80 52 49 42M30 64Q12 42 31 18Q43 40 30 64M28 68Q49 42 77 56Q62 74 28 68M16 89Q-4 77 4 47Q23 66 16 89M13 97Q31 68 61 81Q49 100 13 97" />
            </svg>
            <svg className={styles.chilli} viewBox="0 0 100 96" aria-hidden="true">
              <path d="M7 93Q53 68 63 27Q66 10 85 26Q89 60 34 85Q21 91 7 93" fill="#ce4722" />
              <path d="M60 37Q51 62 27 78" stroke="#ffbd69" strokeWidth="2.8" strokeLinecap="round" fill="none"/>
              <path d="M62 27Q61 14 75 17Q76 7 89 1L94 5Q82 7 80 20Q91 22 86 35L78 27L72 32L70 25Z" fill="currentColor" />
            </svg>
            <Flower className={styles.bloom} />
            <a className={styles.stamp} href="#rates">
              {startingRate !== null ? <>
                <span>Tiffins from</span>
                <strong>₹{startingRate.toLocaleString("en-IN")}</strong>
              </> : <><ChefHat size={27} /><span>Menu &amp; rates</span></>}
              <ChevronDown size={17} />
            </a>
          </div>
        </section>

        <div className={styles.benefits}>
          <div className={styles.wrap}>
            {[
              { icon: Utensils, title: "Daily tiffins", note: "Lunch, dinner & extras" },
              { icon: ReceiptText, title: "Monthly bills", note: "Meal-wise charges" },
              { icon: Wallet, title: "Payments", note: "UPI, cash & bank" },
            ].map(({ icon: Icon, title, note }) => (
              <div key={title}>
                <span><Icon strokeWidth={1.8} /></span>
                <div><h2>{title}</h2><p>{note}</p></div>
              </div>
            ))}
          </div>
        </div>

        <div id="mess-details" className={`${styles.wrap} grid gap-10 py-12 md:grid-cols-[1.6fr_1fr] md:gap-12 md:py-18`}>
          <section id="rates">
            <h2 className="page-heading flex items-center gap-3">Menu &amp; rates <Flower className="size-6 text-primary" /></h2>
            {isLoading ? <p className="mt-5" role="status">Loading rates…</p> : error ? (
              <p className="mt-5">Couldn’t load rates. <button className="font-bold text-primary underline" onClick={() => mutate()}>Try again</button></p>
            ) : rates.length === 0 ? <p className="mt-5">Please contact the mess for rates.</p> : (
              <div className={`mt-6 grid gap-5 ${tiffins.length && extras.length ? "sm:grid-cols-2 sm:gap-8" : ""}`}>
                {tiffins.length > 0 && <div>
                  <h3 className={styles.subheading}>Tiffins</h3><RateList items={tiffins} />
                </div>}
                {extras.length > 0 && <div>
                  <h3 className={styles.subheading}>Extra items</h3><RateList items={extras} />
                </div>}
              </div>
            )}
          </section>
          <section id="contact" className="min-w-0 md:border-l md:border-border md:pl-10">
            <h2 className="page-heading">Contact us</h2>
            <h3 className={`${styles.subheading} mt-6 wrap-anywhere`}>{name}</h3>
            <div className="mt-4 flex items-center gap-3 font-bold">
              <Phone size={19} className="shrink-0 text-primary" />
              {phone ? <a href={`tel:${phone}`} className="hover:underline">{mess?.contactNumber.replace(/^(\d{5})(\d{5})$/, "$1 $2")}</a>
                : <p>{loadingMess ? "Loading…" : "Phone number unavailable"}</p>}
            </div>
            <div className="mt-4 flex items-start gap-3">
              <MapPin size={20} className="mt-0.5 shrink-0 text-primary" />
              <div>
                <address className="whitespace-pre-line wrap-anywhere not-italic">
                  {mess?.address || (loadingMess ? "Loading…" : "Address unavailable")}
                </address>
                {mess?.address && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mess.address)}`}
                  target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-10 items-center gap-1 text-sm font-bold text-leaf hover:underline">
                  Open in Google Maps <ArrowUpRight size={16} />
                </a>}
              </div>
            </div>
          </section>
        </div>
      </main>
      <footer className="border-t border-border py-6 text-center text-sm text-muted-foreground">© {new Date().getFullYear()} {name}</footer>
    </div>
  );
}
