import { v2 as cloudinary } from "cloudinary";

const maxBytes = 2 * 1024 * 1024;
const formats = ["png", "jpg", "jpeg", "webp", "avif", "gif"];

export function imageStorage() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  return CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET
    ? "Cloudinary"
    : "MongoDB";
}

export class ImageSaveError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function saveSettingsImage(
  value: unknown,
  current: string | undefined,
  settingsId: string,
  kind: "logo" | "payment-qr",
) {
  if (value === undefined || value === null) return current;
  if (value === "") return "";
  if (value === current && !current?.startsWith("data:")) return current;

  // Only accept inline uploads. Never forward arbitrary URLs or file paths to the SDK.
  if (typeof value !== "string" || !/^data:image\/(png|jpeg|webp|avif|gif);base64,/i.test(value)) {
    throw new ImageSaveError("Choose a PNG, JPEG, WebP, AVIF or GIF image.", 400);
  }
  const encoded = value.slice(value.indexOf(",") + 1);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 !== 0) {
    throw new ImageSaveError("Invalid image data. Choose the file again.", 400);
  }
  if (Buffer.byteLength(encoded, "base64") > maxBytes) {
    throw new ImageSaveError("Each image must be 2 MB or smaller.", 413);
  }
  if (imageStorage() === "MongoDB") return value;

  try {
    const uploaded = await cloudinary.uploader.upload(value, {
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      resource_type: "image",
      folder: `tiffin/${settingsId}/${kind}`,
      allowed_formats: formats,
      overwrite: false,
      timeout: 20000,
    });
    if (!uploaded.secure_url?.startsWith("https://res.cloudinary.com/")) {
      throw new Error("Missing Cloudinary URL");
    }
    return uploaded.secure_url;
  } catch {
    throw new ImageSaveError("Cloudinary upload failed. Check the image and server credentials. Settings were not saved.", 502);
  }
}
