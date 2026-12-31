import mongoose, { Schema, Document, Model } from "mongoose";

export interface ISetting extends Document {
  messName: string;
  address: string;
  contactNumber: string;
  logo?: string; // Inline image or Cloudinary URL
  upiId?: string; // e.g. upi-id@bank
  upiPhone?: string;
  useContactForUpi: boolean;
  upiQrCode?: string; // Inline image or Cloudinary URL
  theme: "light" | "dark";
  createdAt: Date;
  updatedAt: Date;
}

const SettingSchema = new Schema<ISetting>(
  {
    messName: { type: String, required: true, default: "Swami Samartha Mess" },
    address: { type: String, required: true, default: "123, Main Street, Pune, Maharashtra" },
    contactNumber: { type: String, trim: true, default: "" },
    logo: { type: String },
    upiId: { type: String, default: "" },
    upiPhone: { type: String, default: "", match: /^(?:\d{10})?$/ },
    useContactForUpi: { type: Boolean, default: false },
    upiQrCode: { type: String },
    theme: { type: String, enum: ["light", "dark"], default: "light" },
  },
  { timestamps: true }
);

const Setting: Model<ISetting> =
  mongoose.models.Setting || mongoose.model<ISetting>("Setting", SettingSchema);

export default Setting;
