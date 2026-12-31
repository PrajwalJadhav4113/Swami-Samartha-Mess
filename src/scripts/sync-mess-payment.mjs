// Copy only the selected mess's payment/contact fields from development to hosting.
// Preview: node src/scripts/sync-mess-payment.mjs "Mess name"
// Apply by appending --apply after confirming the name and destination.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import mongoose from "mongoose";

const [messName, action] = process.argv.slice(2);
const local = mongoose.createConnection();
const hosted = mongoose.createConnection();
const options = { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 8000 };

async function readSettings(db, label) {
  const records = await db.collection("settings").find({}).limit(2).toArray();
  if (records.length !== 1 || records[0].messName !== messName) {
    throw new Error(`${label} must contain exactly one settings record matching the supplied mess name.`);
  }
  return records[0];
}

async function open(db, file) {
  try {
    const { MONGODB_URI } = parseEnv(readFileSync(file, "utf8"));
    if (!MONGODB_URI) throw new Error();
    await db.openUri(MONGODB_URI, options);
  } catch {
    throw new Error(`Could not connect using ${file}. Check MONGODB_URI and database availability.`);
  }
}

async function sync() {
  if (!messName || (action && action !== "--apply")) {
    throw new Error('Usage: node src/scripts/sync-mess-payment.mjs "Mess name" [--apply]');
  }
  await open(local, ".env.development.local");
  const source = await readSettings(local, "Local database");
  const { contactNumber, upiPhone, useContactForUpi, upiId, upiQrCode } = source;
  if (!contactNumber || !/^\d{10}$/.test(upiPhone) || !upiId || !upiQrCode?.startsWith("data:image/")) {
    throw new Error("Complete the local contact, payment phone, UPI ID and QR first.");
  }
  await open(hosted, ".env.local");
  const target = await readSettings(hosted, "Hosted database");
  const fields = { contactNumber, upiPhone, useContactForUpi: !!useContactForUpi, upiId, upiQrCode };
  const changed = Object.keys(fields).filter(key => target[key] !== fields[key]);
  console.log(messName, "Changed fields:", changed.join(", ") || "none");
  if (!changed.length || action !== "--apply") return;

  const result = await hosted.collection("settings").updateOne(
    { _id: target._id, messName, updatedAt: target.updatedAt ?? null },
    { $set: { ...fields, updatedAt: new Date() } }
  );
  if (!result.matchedCount) throw new Error("Hosted settings changed during the sync. Review them first.");
  const saved = await readSettings(hosted, "Hosted database");
  if (Object.keys(fields).some(key => saved[key] !== fields[key])) {
    throw new Error("Hosted payment settings could not be verified.");
  }
  console.log("Hosted contact and payment settings verified.");
}

try {
  await sync();
} catch (error) {
  console.error(error.constructor === Error ? error.message : "Database operation failed.");
  process.exitCode = 1;
} finally {
  await Promise.all([local.close(), hosted.close()]);
}
