import Image from "next/image";
import { MessLogo } from "./MessLogo";

type BrandDetails = { messName: string; logo?: string };

export function Brand({ mess }: { mess?: BrandDetails }) {
  if (mess?.logo) return <MessLogo mess={mess} className="h-12 w-36 max-w-full" />;

  const name = mess?.messName || "Swami Samarth Mess";
  const hasSuffix = /\sMess$/i.test(name);
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Image src="/icon.svg" alt="" width={46} height={50} unoptimized className="w-9 shrink-0 sm:w-11" />
      <span className="flex min-w-0 flex-col gap-1 font-display text-[1.1rem] font-bold leading-none tracking-tight sm:text-[1.35rem]">
        <span className="line-clamp-2 wrap-anywhere">{hasSuffix ? name.slice(0, -5) : name}</span>
        {hasSuffix && <span className="flex items-center gap-2 font-sans text-[11px] font-extrabold tracking-[.3em] text-primary before:h-px before:w-5 before:bg-current after:h-px after:w-5 after:bg-current">MESS</span>}
      </span>
    </span>
  );
}

export function Flower({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={className} fill="currentColor">
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d="M20 15Q10 3 20 1Q30 3 20 15" transform={`rotate(${45 * i} 20 20)`} />
      ))}
      <circle cx="20" cy="20" r="4" />
    </svg>
  );
}
