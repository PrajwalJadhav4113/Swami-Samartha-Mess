"use client";

import Image from "next/image";
import { useState } from "react";

type Brand = { logo?: string; messName: string };
const defaultLogo = "/swami-samarth-header.png";

export function MessLogo({ mess, className }: { mess?: Brand; className: string }) {
  const [failed, setFailed] = useState<string>();
  const logo = mess?.logo;
  const src = logo && logo !== failed && /^(https:\/\/res\.cloudinary\.com\/|data:image\/)/i.test(logo)
    ? logo
    : defaultLogo;
  const name = mess?.messName || "Swami Samarth Mess";

  return (
    <span className={`relative inline-flex items-center justify-center overflow-hidden rounded-lg ${className}`}>
      {src !== failed ? (
        <Image src={src} alt={name} fill unoptimized={src !== defaultLogo} sizes="240px" loading="eager"
          className="bg-white object-contain" onError={() => setFailed(src)} />
      ) : (
        <span className="text-center font-extrabold leading-tight tracking-tight">{name}</span>
      )}
    </span>
  );
}
