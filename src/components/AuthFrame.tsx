import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand, Flower } from "./Brand";
import { ThemeButton } from "./ThemeButton";
import { useBusinessSettings } from "@/lib/useBusinessSettings";

export function AuthFrame({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  const { data: mess } = useBusinessSettings(true);
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-background">
      <div aria-hidden="true" className="absolute top-1/2 left-1/2 -z-10 aspect-square w-[max(49rem,90vw)] max-w-[82rem] -translate-1/2 bg-[url(/mandala.svg)] bg-contain opacity-25" />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-8 sm:py-5">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold hover:text-primary"><ArrowLeft size={18} /> Home</Link>
        <ThemeButton />
      </header>
      <main className={`mx-auto my-auto w-full px-3 pb-10 sm:px-5 ${wide ? "max-w-2xl" : "max-w-[490px]"}`}>
        <div className="rounded-3xl border border-border bg-card px-5 py-6 shadow-[0_12px_45px_#5439090c] sm:px-9 sm:py-8">
          <div className="mb-6 flex items-center justify-center gap-5">
            <Flower className="size-4 shrink-0 text-amber-500" />
            <Brand mess={mess} />
            <Flower className="size-4 shrink-0 text-amber-500" />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
