"use client";

import { useState } from "react";
import Image from "next/image";
import { Copy, Download, QrCode } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { useBusinessSettings } from "@/lib/useBusinessSettings";

function PaymentDetail({ label, value }: { label: string; value: string }) {
  const { success, error } = useToast();

  async function copyValue() {
    try {
      await navigator.clipboard.writeText(value);
      success(`${label} copied`);
    } catch {
      error("Select the payment detail and copy it manually.");
    }
  }

  return (
    <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/60 py-2 pl-3 pr-1">
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="select-all break-all text-sm font-bold tabular-nums">{value}</dd>
      </div>
      <button type="button" onClick={copyValue} aria-label={`Copy ${label}`} title={`Copy ${label}`}
        className="shrink-0 rounded-lg p-3 text-muted-foreground hover:bg-card hover:text-foreground print:hidden">
        <Copy className="size-4" />
      </button>
    </div>
  );
}

function PaymentQr({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  const cloudImage = /^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\//.test(src);
  const format = cloudImage
    ? /\.(png|jpe?g|webp|gif|avif)$/i.exec(src)?.[1].toLowerCase()
    : /^data:image\/(png|jpeg|webp|gif|avif);base64,/i.exec(src)?.[1].toLowerCase();
  const downloadUrl = cloudImage
    ? src.replace("/image/upload/", "/image/upload/fl_attachment:upi-payment-qr/")
    : src;
  if (!format || failed) {
    return <p className="text-sm text-muted-foreground">QR unavailable. Ask the owner for a new code.</p>;
  }

  return (
    <div className="mx-auto w-full max-w-64 shrink-0 space-y-2">
      <div className="rounded-2xl border border-border bg-white p-2">
        <Image src={src} alt="Scan to pay by UPI" width={192} height={192} unoptimized
          className="h-auto w-full" onError={() => setFailed(true)} />
      </div>
      <a href={downloadUrl} download={`upi-payment-qr.${format === "jpeg" ? "jpg" : format}`}
        className="flex items-center justify-center gap-2 rounded-xl border border-border py-2.5 text-sm font-semibold hover:bg-muted print:hidden">
        <Download className="size-4" /> Download QR
      </a>
    </div>
  );
}

export function UpiPaymentCard({ className = "" }: { className?: string }) {
  const { data, error, isLoading, mutate } = useBusinessSettings();
  const phone = data?.upiPhone;
  const upiId = data?.upiId?.trim();
  const qr = data?.upiQrCode;

  return (
    <section className={`@container min-w-0 space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm ${className}`}>
      <h3 className="flex items-center gap-2 font-bold">
        <QrCode className="size-5 text-primary" /> Pay by UPI
      </h3>
      {error ? (
        <p className="text-sm text-muted-foreground">
          Couldn’t load payment details.{" "}
          <button type="button" onClick={() => mutate()} className="font-semibold underline">Retry</button>
        </p>
      ) : isLoading ? (
        <p className="text-sm text-muted-foreground">Loading payment details…</p>
      ) : qr || phone || upiId ? (
        <div className="flex flex-col items-center gap-4 @lg:flex-row @lg:gap-6">
          {qr && <PaymentQr key={qr} src={qr} />}
          <div className="w-full min-w-0 space-y-3">
            <p className="break-words text-base font-bold">{data?.messName}</p>
            {(phone || upiId) && (
              <dl className="space-y-2">
                {phone && <PaymentDetail label="UPI phone number" value={phone} />}
                {upiId && <PaymentDetail label="UPI ID" value={upiId} />}
              </dl>
            )}
            <p className="text-xs leading-relaxed text-muted-foreground">
              {qr && "Scan the QR or download it and open it in your UPI app. "}
              Check the recipient’s name before paying.
            </p>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Contact the owner for payment details.</p>
      )}
    </section>
  );
}
