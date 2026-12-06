import { v2 as cloudinary } from "cloudinary";
import { env } from "../config/env";
import { HttpError } from "./http";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ALLOWED_FORMATS = "jpg,png,webp";

export interface UploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  allowedFormats: string;
  signature: string;
  maxBytes: number;
}

/** Signs a direct browser upload. The server never touches the file itself. */
export function signUpload(folder: string): UploadSignature {
  if (!env.features.uploads) throw new HttpError(503, "Image uploads are not configured");
  const timestamp = Math.round(Date.now() / 1000);
  const params = { timestamp, folder, allowed_formats: ALLOWED_FORMATS };
  const signature = cloudinary.utils.api_sign_request(params, env.CLOUDINARY_API_SECRET as string);
  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME as string,
    apiKey: env.CLOUDINARY_API_KEY as string,
    timestamp,
    folder,
    allowedFormats: ALLOWED_FORMATS,
    signature,
    maxBytes: MAX_UPLOAD_BYTES,
  };
}
