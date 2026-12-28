import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import Customer from "@/models/Customer";
import MenuItem from "@/models/MenuItem";
import DailyMealRecord from "@/models/DailyMealRecord";
import DailyMealItem from "@/models/DailyMealItem";
import { verifyToken } from "@/lib/jwt";
import { cookies } from "next/headers";

async function isOwner() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  if (!token) return false;
  const payload = await verifyToken(token);
  return payload && payload.role === "owner";
}

export async function GET(request: Request) {
  try {
    if (!(await isOwner())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const dateStr = searchParams.get("date");

    if (!dateStr) {
      return NextResponse.json({ error: "Date parameter is required" }, { status: 400 });
    }

    const targetDate = new Date(`${dateStr}T00:00:00.000Z`);

    // Fetch all active customers
    const customers = await Customer.find({ status: "active" }).sort({ name: 1 });

    // Fetch daily meal records for this date
    const mealRecords = await DailyMealRecord.find({ date: targetDate });
    const mealRecordsMap = new Map(
      mealRecords.map((r) => [r.customerId.toString(), r])
    );

    // Fetch extra meal items for this date
    const extraItems = await DailyMealItem.find({ date: targetDate });
    const extraItemsMap = new Map<string, any[]>();
    extraItems.forEach((item) => {
      const cId = item.customerId.toString();
      if (!extraItemsMap.has(cId)) {
        extraItemsMap.set(cId, []);
      }
      extraItemsMap.get(cId)!.push(item);
    });

    const responseData = customers.map((c) => {
      const cId = c._id.toString();
      const record = mealRecordsMap.get(cId);
      const extras = extraItemsMap.get(cId) || [];

      return {
        customerId: cId,
        customerName: c.name,
        pricingType: c.pricingType || "standard",
        morningMeal: record?.morningMeal || "none",
        nightMeal: record?.nightMeal || "none",
        notes: record?.notes || "",
        dietPreference: c.dietPreference || "both",
        extras: extras.map((e) => ({
          menuItemId: e.menuItemId.toString(),
          name: e.name,
          price: e.price,
          quantity: e.quantity,
          notes: e.notes || "",
        })),
      };
    });

    return NextResponse.json(responseData);
  } catch (error: any) {
    console.error("Get Meals API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    if (!(await isOwner())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    await connectToDatabase();
    const { date: dateStr, records } = await request.json();

    if (!dateStr || !records || !Array.isArray(records)) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const targetDate = new Date(`${dateStr}T00:00:00.000Z`);

    // Fetch current prices of active menu items for snapshots
    const menuItems = await MenuItem.find({ isActive: true });
    const normalPricesMap = new Map(menuItems.map((m) => [m.name, m.price]));
    const specialPricesMap = new Map(menuItems.map((m) => [m.name, m.specialPrice || m.price]));
    const menuItemsMap = new Map(menuItems.map((m) => [m._id.toString(), m]));

    // Fetch active customers to check their pricing profiles
    const customers = await Customer.find({ status: "active" });
    const customersMap = new Map(customers.map((c) => [c._id.toString(), c]));

    // A sheet save resubmits the full day, including extras already on an invoice.
    const billedExtras = await DailyMealItem.find({
      date: targetDate,
      $or: [{ billId: { $ne: null } }, { billingStatus: "BILLED" }],
    });
    const billedQty = new Map<string, number>();
    for (const item of billedExtras) {
      const key = item.customerId + "/" + item.menuItemId;
      billedQty.set(key, (billedQty.get(key) ?? 0) + item.quantity);
    }
    const remainingExtras = records.map(record => {
      const extras = Array.isArray(record.extras) ? record.extras : [];
      return extras.map((extra: { menuItemId: string; quantity: number }) => {
        const key = record.customerId + "/" + extra.menuItemId;
        const quantity = Number(extra.quantity);
        const billed = billedQty.get(key) ?? 0;
        const included = Math.min(billed, quantity);
        billedQty.set(key, billed - included);
        return { ...extra, quantity: quantity - included };
      });
    });
    const submitted = new Set(records.map(record => String(record.customerId)));
    if (billedExtras.some(item => submitted.has(String(item.customerId)) &&
      (billedQty.get(item.customerId + "/" + item.menuItemId) ?? 0) > 0)) {
      return NextResponse.json({ error: "An invoiced extra cannot be removed here. Review the existing bill first." }, { status: 409 });
    }

    // Process each customer record
    for (const [index, record] of records.entries()) {
      const { customerId, morningMeal, nightMeal, notes } = record;
      const extras = remainingExtras[index];
      const customer = customersMap.get(customerId.toString());
      const isSpecial = customer && customer.pricingType === "special";

      // Determine base prices based on customer's pricing type
      const activePrices = isSpecial ? specialPricesMap : normalPricesMap;

      const mFull = activePrices.get("Morning Full Tiffin") || 80;
      const mHalf = activePrices.get("Morning Half Tiffin") || 50;
      const nFull = activePrices.get("Night Full Tiffin") || 80;
      const nHalf = activePrices.get("Night Half Tiffin") || 50;

      // 1. Determine price snapshot based on meal selection
      let morningPrice = 0;
      if (morningMeal === "full") morningPrice = mFull;
      else if (morningMeal === "half") morningPrice = mHalf;

      let nightPrice = 0;
      if (nightMeal === "full") nightPrice = nFull;
      else if (nightMeal === "half") nightPrice = nHalf;

      // 2. Upsert DailyMealRecord
      await DailyMealRecord.findOneAndUpdate(
        { customerId, date: targetDate },
        {
          morningMeal,
          morningPrice,
          nightMeal,
          nightPrice,
          notes,
        },
        { upsert: true, returnDocument: "after" }
      );

      // 3. Replace only the unbilled quantities and retain invoice links
      await DailyMealItem.deleteMany({ customerId, date: targetDate, billId: null, billingStatus: { $ne: "BILLED" } });

      // 4. Save new extra items
      if (extras && Array.isArray(extras) && extras.length > 0) {
        const itemsToSave = extras
          .filter((ext: any) => ext.menuItemId && ext.quantity > 0)
          .map((ext: any) => {
            const mItem = menuItemsMap.get(ext.menuItemId.toString());
            let price = 0;
            if (mItem) {
              price = isSpecial ? (mItem.specialPrice || mItem.price) : mItem.price;
            } else {
              price = ext.price || 0;
            }

            return {
              customerId,
              date: targetDate,
              menuItemId: ext.menuItemId,
              name: mItem ? mItem.name : ext.name,
              price,
              quantity: ext.quantity,
              notes: ext.notes || "",
            };
          });

        if (itemsToSave.length > 0) {
          await DailyMealItem.insertMany(itemsToSave);
        }
      }
    }

    return NextResponse.json({ success: true, message: "Meals saved successfully" });
  } catch (error: any) {
    console.error("Save Meals API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
