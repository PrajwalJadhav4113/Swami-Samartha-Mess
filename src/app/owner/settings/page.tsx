"use client";

import React, { useState, useEffect } from "react";
import { useToast } from "@/components/ui/Toast";
import { Settings, Save, Download, Upload, QrCode, Loader2 } from "lucide-react";
import { Brand } from "@/components/Brand";
import { CustomerExcelButton } from "@/components/CustomerExcelButton";

interface SettingFields {
  messName: string;
  address: string;
  contactNumber: string;
  logo?: string;
  upiId?: string;
  upiPhone?: string;
  useContactForUpi?: boolean;
  upiQrCode?: string;
  imageStorage?: "Cloudinary" | "MongoDB";
}

export default function BusinessSettings() {
  const { success, error } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [backupLoading, setBackupLoading] = useState(false);

  // Form states
  const [messName, setMessName] = useState("Swami Samartha Mess");
  const [address, setAddress] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [upiId, setUpiId] = useState("");
  const [upiPhone, setUpiPhone] = useState("");
  const [useContactForUpi, setUseContactForUpi] = useState(false);
  
  const [imageStorage, setImageStorage] = useState<SettingFields["imageStorage"]>();
  const [imageChanges, setImageChanges] = useState<Pick<SettingFields, "logo" | "upiQrCode">>({});
  const [readingImages, setReadingImages] = useState(0);
  const [savedImages, setSavedImages] = useState<Pick<SettingFields, "logo" | "upiQrCode">>({});
  const { logo, upiQrCode } = { ...savedImages, ...imageChanges };

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/owner/settings");
      if (!res.ok) throw new Error("Could not load settings");
      const data: SettingFields = await res.json();
      setMessName(data.messName);
      setAddress(data.address);
      setContactNumber(data.contactNumber);
      setUpiId(data.upiId || "");
      setUpiPhone(data.upiPhone || "");
      setUseContactForUpi(data.useContactForUpi ?? false);
      setImageStorage(data.imageStorage ?? "MongoDB");
      setSavedImages({ logo: data.logo, upiQrCode: data.upiQrCode });
    } catch (err: any) {
      error(err.message || "Could not load settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  // Helper to read file and convert to base64
  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: "logo" | "upiQrCode"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    if (!["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"].includes(file.type)) {
      error("Choose a PNG, JPG, WebP, GIF or AVIF image.");
      return;
    }

    if (file.size > 1024 * 1024 * 2) {
      error("Image must be smaller than 2MB");
      return;
    }

    const reader = new FileReader();
    setReadingImages((count) => count + 1);
    reader.onloadend = () => setReadingImages((count) => count - 1);
    reader.onerror = () => error("Could not read the selected image.");
    reader.onload = () => {
      const image = reader.result as string;
      setImageChanges((changes) => ({ ...changes, [field]: image }));
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/owner/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messName,
          address,
          contactNumber,
          upiId: upiId.trim(),
          useContactForUpi,
          upiPhone: useContactForUpi ? contactNumber : upiPhone,
          ...imageChanges,
        }),
      });

      if (!res.ok) {
        const response = await res.json();
        throw new Error(response.error || "Failed to save settings");
      }
      success("Mess details saved");
      
      // Force reload layout title
      window.location.reload();
    } catch (err: any) {
      error(err.message || "Could not save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadBackup = async () => {
    setBackupLoading(true);
    try {
      const res = await fetch("/api/owner/backup");
      if (!res.ok) throw new Error("Could not make the backup");

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `swami-samartha-mess-backup-${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      success("Backup downloaded", "Backup Complete");
    } catch (err: any) {
      error(err.message || "Could not download the backup");
    } finally {
      setBackupLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="h-10 w-10 text-primary animate-spin" />
        <p className="text-sm text-muted-foreground">Loading settings...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl animate-in fade-in duration-300">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Mess Settings</h2>
        <p className="text-sm text-muted-foreground">
          Change your mess name, contact number, logo and UPI details here.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Main Settings Form */}
        <div className="md:col-span-2 bg-card border border-border p-6 rounded-2xl shadow-sm space-y-4">
          <h3 className="font-bold text-base flex items-center gap-2 mb-2">
            <Settings className="h-5 w-5 text-primary" />
            <span>Mess Details</span>
          </h3>

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-muted-foreground uppercase block mb-1">
                Mess Name *
              </label>
              <input
                type="text"
                required
                value={messName}
                onChange={(e) => setMessName(e.target.value)}
                className="w-full px-3 py-2 bg-muted border border-transparent rounded-lg focus:border-primary/20 focus:bg-card focus:outline-none transition text-sm font-semibold"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-muted-foreground uppercase block mb-1">
                Mess Address *
              </label>
              <textarea
                required
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 bg-muted border border-transparent rounded-lg focus:border-primary/20 focus:bg-card focus:outline-none transition text-sm font-semibold resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="contact-phone" className="text-xs font-bold text-muted-foreground uppercase block mb-1">
                  Contact Phone *
                </label>
                <input
                  id="contact-phone"
                  type="tel"
                  required
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  className="w-full px-3 py-2 bg-muted border border-transparent rounded-lg focus:border-primary/20 focus:bg-card focus:outline-none transition text-sm font-semibold"
                />
              </div>
              <div>
                <label htmlFor="upi-id" className="text-xs font-bold text-muted-foreground uppercase block mb-1">
                  UPI ID
                </label>
                <input
                  id="upi-id"
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="e.g. pay@okaxis"
                  className="w-full px-3 py-2 bg-muted border border-transparent rounded-lg focus:border-primary/20 focus:bg-card focus:outline-none transition text-sm font-semibold"
                />
              </div>
            </div>

            <label className="flex gap-2 items-center text-sm font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={useContactForUpi}
                onChange={(e) => setUseContactForUpi(e.target.checked)}
                className="size-4 accent-primary"
              />
              Use contact number for UPI payments
            </label>
            <div>
              <label htmlFor="upi-phone" className="text-xs font-bold text-muted-foreground uppercase block mb-1">
                UPI payment phone
              </label>
              <input
                id="upi-phone"
                type="tel"
                value={useContactForUpi ? contactNumber : upiPhone}
                readOnly={useContactForUpi}
                onChange={(e) => setUpiPhone(e.target.value)}
                placeholder="10-digit mobile number"
                aria-describedby="upi-phone-help"
                className="w-full px-3 py-2 bg-muted border border-transparent rounded-lg focus:border-primary/20 focus:bg-card focus:outline-none transition text-sm font-semibold"
              />
              <p id="upi-phone-help" className="mt-1.5 text-xs text-muted-foreground">
                {useContactForUpi
                  ? "Editing Contact Phone also changes the payment number. Update the QR and UPI ID separately if the recipient changes."
                  : "Customers can copy this number to pay by UPI. Leave it blank to hide it."}
              </p>
            </div>

            <button
              type="submit"
              disabled={saving || readingImages > 0 || !imageStorage}
              className="inline-flex items-center gap-1.5 bg-primary hover:bg-primary/95 text-white font-semibold text-sm px-4 py-2.5 rounded-xl hover-lift shadow transition mt-2 cursor-pointer"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>Save settings</span>
            </button>
          </form>
        </div>

        {/* UPI QR & logo uploaders + Backup card */}
        <div className="space-y-6">
          {/* Images Upload block */}
          <div className="bg-card border border-border p-6 rounded-2xl shadow-sm space-y-4">
            <h4 className="font-bold text-sm">Logo & Payment QR</h4>
            <p className="text-xs text-muted-foreground">
              {imageStorage ? <>New uploads go to <strong>{imageStorage}</strong> when you save.</> : "Unable to load image settings. Reload to try again."}
            </p>
            
            {/* Logo */}
            <div className="space-y-2">
              <span className="text-sm font-semibold block">Mess Logo</span>
              <div className="flex flex-col items-start gap-3">
                <div className="max-w-full py-1">
                  <Brand mess={{ logo, messName }} />
                </div>
                <label className="px-3 min-h-11 py-2 border border-border bg-card hover:bg-muted text-sm font-bold rounded-lg cursor-pointer transition flex items-center gap-1">
                  <Upload className="h-3 w-3" />
                  <span>Upload Logo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                    disabled={saving || readingImages > 0}
                    onChange={(e) => handleImageUpload(e, "logo")}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* UPI QR */}
            <div className="space-y-2 pt-2 border-t border-border">
              <span className="text-sm font-semibold block">UPI payment QR</span>
              <div className="flex flex-col items-start gap-3">
                <div className="w-full max-w-52 bg-white border border-border rounded-lg flex items-center justify-center text-muted-foreground overflow-hidden">
                  {upiQrCode ? (
                    <img src={upiQrCode} alt="UPI QR" className="w-full h-auto" />
                  ) : (
                    <QrCode className="size-8 my-5" />
                  )}
                </div>
                <label className="px-3 min-h-11 py-2 border border-border bg-card hover:bg-muted text-sm font-bold rounded-lg cursor-pointer transition flex items-center gap-1">
                  <Upload className="h-3 w-3" />
                  <span>{upiQrCode ? "Replace QR" : "Upload QR"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                    disabled={saving || readingImages > 0}
                    onChange={(e) => handleImageUpload(e, "upiQrCode")}
                    className="hidden"
                  />
                </label>
              </div>
              {upiQrCode && (
                <button type="button" disabled={saving || readingImages > 0} onClick={() => setImageChanges((changes) => ({ ...changes, upiQrCode: "" }))} className="text-xs font-semibold text-destructive hover:underline">
                  Remove QR
                </button>
              )}
              <p className="text-xs text-muted-foreground">
                Upload your payment QR (up to 2 MB). Customers can scan or download it after you save.
              </p>
            </div>
          </div>

          {/* Backup block */}
          <div className="bg-card border border-border p-6 rounded-2xl shadow-sm space-y-3">
            <h4 className="font-bold text-sm">Backup</h4>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Save daily meals, monthly totals, extras and holidays in Excel. For one customer, open their profile. Keep these files private.
            </p>
            <div className="grid"><CustomerExcelButton /></div>
            <button
              onClick={handleDownloadBackup}
              disabled={backupLoading}
              className="w-full inline-flex items-center justify-center gap-1.5 border border-border bg-card hover:bg-muted font-bold text-xs py-2.5 rounded-xl transition cursor-pointer"
            >
              {backupLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              <span>Download Backup (JSON)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
