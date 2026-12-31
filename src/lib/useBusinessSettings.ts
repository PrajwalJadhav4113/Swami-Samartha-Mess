import useSWR from "swr";
import type { ISetting } from "@/models/Setting";

type BusinessSettings = Pick<ISetting, "messName" | "logo" | "address" | "contactNumber" | "upiId" | "upiPhone" | "upiQrCode">;

export function useBusinessSettings(publicOnly = false) {
  return useSWR<BusinessSettings>(["/api/owner/settings", publicOnly], async ([url, isPublic]: [string, boolean]) => {
    const response = await fetch(url, { credentials: isPublic ? "omit" : "same-origin" });
    if (!response.ok) throw new Error("Could not load mess details.");
    return response.json();
  });
}
