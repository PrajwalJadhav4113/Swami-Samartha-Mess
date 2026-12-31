import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import Setting from "@/models/Setting";
import { verifyToken } from "@/lib/jwt";
import { cookies } from "next/headers";
import { imageStorage, ImageSaveError, saveSettingsImage } from "@/lib/settings-images";

async function getRole() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  if (!token) return null;
  const payload = await verifyToken(token);
  return payload?.role;
}

export async function GET() {
  try {
    await connectToDatabase();

    const settings = (await Setting.findOne()) ?? new Setting();
    const role = await getRole();
    const result = settings.toObject();
    if (role !== "owner" && role !== "customer") {
      return NextResponse.json({
        messName: result.messName,
        address: result.address,
        contactNumber: result.contactNumber,
        logo: result.logo,
        theme: result.theme,
      }, { headers: { "Cache-Control": "private, no-store" } });
    }
    return NextResponse.json(role === "owner" ? { ...result, imageStorage: imageStorage() } : result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error: any) {
    console.error("Get Settings API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    if ((await getRole()) !== "owner") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    await connectToDatabase();
    const data = await request.json();
    const settings = (await Setting.findOne()) ?? new Setting();
    const linked = data.useContactForUpi ?? settings.useContactForUpi;
    const contact = data.contactNumber ?? settings.contactNumber;
    if (typeof linked !== "boolean" || typeof contact !== "string" || !contact.trim()) {
      return NextResponse.json({ error: "Enter the contact phone number." }, { status: 400 });
    }
    const rawPhone = linked ? contact : data.upiPhone ?? settings.upiPhone ?? "";
    const phone = typeof rawPhone === "string" ? rawPhone.replace(/[\s-]/g, "") : null;
    if (phone === null || ((linked || phone) && !/^(?:\+91)?\d{10}$/.test(phone))) {
      return NextResponse.json({ error: "Enter a 10-digit UPI mobile number." }, { status: 400 });
    }

    settings.messName = data.messName ?? settings.messName;
    settings.address = data.address ?? settings.address;
    settings.contactNumber = contact;
    settings.upiId = data.upiId ?? settings.upiId;
    settings.useContactForUpi = linked;
    settings.upiPhone = phone.replace(/^\+91/, "");
    settings.theme = data.theme ?? settings.theme;

    await settings.validate();
    const settingsId = settings._id.toString();
    settings.logo = await saveSettingsImage(data.logo, settings.logo, settingsId, "logo");
    settings.upiQrCode = await saveSettingsImage(data.upiQrCode, settings.upiQrCode, settingsId, "payment-qr");
    await settings.save();
    return NextResponse.json(settings);
  } catch (error) {
    if (error instanceof ImageSaveError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Save Settings API Error:", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
