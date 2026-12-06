import { getFirebaseAuth } from "./firebase";

/* ---------------- config ---------------- */

const FALLBACK_DEV_URL = "http://localhost:10000"; // dev-only fallback
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV !== "production" ? FALLBACK_DEV_URL : "")).replace(/\/+$/, "");
export const SOCKET_URL = (process.env.NEXT_PUBLIC_SOCKET_URL || API_URL).replace(/\/+$/, "");

/* ---------------- shared types ---------------- */

export type Role = "BUYER" | "AGENT" | "VENDOR" | "DRIVER" | "ADMIN";
export type UserStatus = "ACTIVE" | "PENDING" | "SUSPENDED";
export type OrderStatus = "CREATED" | "PAYMENT_PENDING" | "PAID" | "PICKED_UP" | "IN_TRANSIT" | "DELIVERED" | "CANCELLED";
export type ProductCategory = "SEED" | "FERTILIZER" | "PESTICIDE" | "FEED" | "TOOL";

export interface AppUser {
  id: string;
  email: string;
  name: string;
  photoUrl: string | null;
  phone: string | null;
  role: Role;
  status: UserStatus;
  requestedRole: Role | null;
}
export interface Paged<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
}
export interface Crop {
  id: string;
  slug: string;
  nameEn: string;
  nameBn: string;
  category: string;
}
export interface GeoDivision {
  id: number;
  name: string;
  bnName: string;
  lat: number;
  lng: number;
}
export interface GeoDistrict extends GeoDivision {
  divisionId: number;
}
export interface GeoUpazila {
  id: number;
  districtId: number;
  name: string;
  bnName: string;
}
export interface PriceRow {
  id: string;
  cropId: string;
  district: string;
  pricePerKg: string;
  source: string;
  isDemo: boolean;
  recordedAt: string;
  crop: { slug: string; nameEn: string; nameBn: string };
}
export interface PricePoint {
  date: string;
  price: number;
}
export interface Forecast {
  history: PricePoint[];
  forecast: PricePoint[];
  method: string;
  slopePerDay: number;
  isDemo: boolean;
  disclaimer: string;
}
export interface WeatherDay {
  date: string;
  tempMaxC: number | null;
  tempMinC: number | null;
  precipitationMm: number | null;
  windMaxKmh: number | null;
}
export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  brand: string | null;
  unit: string;
  price: string;
  stock: number;
  batchNo: string | null;
  imageUrls: string[];
  verified: boolean;
  isDemo: boolean;
  lat: number;
  lng: number;
  district: string;
  vendorId: string;
  vendor?: { id: string; name: string; vendorProfile: { shopName: string; district: string; upazila: string } | null };
  distanceKm?: number;
}
export interface Listing {
  id: string;
  farmerName: string;
  cropId: string;
  quantityKg: number;
  askPricePerKg: string;
  district: string;
  lat: number;
  lng: number;
  imageUrls: string[];
  status: "OPEN" | "RESERVED" | "SOLD" | "CANCELLED";
  isDemo: boolean;
  createdAt: string;
  agentId: string;
  crop: { slug: string; nameEn: string; nameBn: string };
  agent?: { id: string; name: string };
  _count?: { bids: number };
}
export interface Bid {
  id: string;
  listingId: string;
  buyerId: string;
  pricePerKg: string;
  quantityKg: number;
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  createdAt: string;
  buyer?: { id: string; name: string; phone: string | null };
  order?: { id: string } | null;
  listing?: { id: string; district?: string; askPricePerKg?: string; quantityKg?: number; crop: { nameEn: string; nameBn: string } };
}
export interface Party {
  id: string;
  name: string;
  phone: string | null;
}
export interface Order {
  id: string;
  type: "INPUT" | "PRODUCE";
  status: OrderStatus;
  paymentMethod: "COD" | "ONLINE";
  totalAmount: string;
  commissionAmount: string;
  deliveryAddress: string;
  deliveryLat: number | null;
  deliveryLng: number | null;
  buyerId: string;
  sellerId: string;
  driverId: string | null;
  createdAt: string;
  updatedAt: string;
  items: { id: string; name: string; quantity: number; unitPrice: string }[];
  buyer: Party;
  seller: Party;
  driver: Party | null;
  payments: { id: string; tranId: string; status: string; amount: string }[];
}
export interface VendorProfile {
  shopName: string;
  district: string;
  upazila: string;
  address: string;
  lat: number;
  lng: number;
}
export interface AdvisorResult {
  answer: string;
  usedPriceData: boolean;
  hasDemoData: boolean;
  disclaimer: string;
}
export type DiagnoseResult =
  | { supportedCrop: false; cropSlug: string; advice: string; escalateToAgriOfficer: boolean; disclaimer: string }
  | {
      supportedCrop: true;
      cropSlug: string;
      likelyConditionKey: string;
      confidence: "low" | "medium" | "high";
      symptomsObserved: string[];
      recommendedSteps: string[];
      escalateToAgriOfficer: boolean;
      disclaimer: string;
      match: { nameBn: string; nameEn: string; safetyNote: string; reviewStatus: string } | null;
    };
export interface AdminStats {
  usersByRole: Record<string, number>;
  pendingRequests: number;
  ordersByStatus: Record<string, number>;
  gmv: string | number;
  commission: string | number;
  products: number;
  openListings: number;
}

/* ---------------- errors and "server waking up" ---------------- */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type WakingListener = (waking: boolean) => void;
const wakingListeners = new Set<WakingListener>();
let wakingCount = 0;

export function onServerWaking(listener: WakingListener): () => void {
  wakingListeners.add(listener);
  return () => {
    wakingListeners.delete(listener);
  };
}
function bumpWaking(delta: number): void {
  wakingCount += delta;
  wakingListeners.forEach((l) => l(wakingCount > 0));
}

const WAKE_NOTICE_MS = 4000;

async function attempt(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const killTimer = setTimeout(() => controller.abort(), timeoutMs);
  let announced = false;
  const wakeTimer = setTimeout(() => {
    announced = true;
    bumpWaking(1);
  }, WAKE_NOTICE_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(killTimer);
    clearTimeout(wakeTimer);
    if (announced) bumpWaking(-1);
  }
}

export async function getIdToken(forceRefresh = false): Promise<string | null> {
  const user = getFirebaseAuth().currentUser;
  return user ? user.getIdToken(forceRefresh) : null;
}

interface FetchOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: boolean;
}

/** JSON API helper: attaches a fresh ID token and retries once if the free server is waking up. */
export async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.auth !== false) {
    const token = await getIdToken();
    if (!token) {
      if (options.auth === true) throw new ApiError(401, "Please sign in first");
    } else headers.Authorization = `Bearer ${token}`;
  }
  const init: RequestInit = {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  };
  const url = `${API_URL}/api${path}`;

  if (!API_URL) {
    throw new ApiError(0, "NEXT_PUBLIC_API_URL is not set. Add it in the Vercel project settings and redeploy.");
  }

  // Free hosting sleeps: GETs are safe to repeat, so they get an extra attempt; every method retries
  // on network failure or a gateway error (502/503/504), which means the request never reached the app.
  const maxAttempts = (options.method ?? "GET") === "GET" ? 3 : 2;
  const timeouts = [30_000, 70_000, 70_000];
  let res: Response | null = null;
  for (let attemptNo = 0; attemptNo < maxAttempts; attemptNo++) {
    if (attemptNo > 0) await new Promise((resolve) => setTimeout(resolve, 1500 * attemptNo));
    try {
      res = await attempt(url, init, timeouts[attemptNo]);
      if (![502, 503, 504].includes(res.status)) break;
    } catch {
      res = null;
    }
  }
  if (!res) throw new ApiError(0, "Cannot reach the server. Please check your connection and try again.");
  if (res.status === 204) return undefined as T;
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  if (!res.ok) {
    const message = (json as { error?: { message?: string } } | null)?.error?.message ?? res.statusText ?? "Request failed";
    throw new ApiError(res.status, message);
  }
  return json as T;
}

/* ---------------- Cloudinary signed direct upload ---------------- */

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

interface UploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  allowedFormats: string;
  signature: string;
}

export async function uploadImage(file: File): Promise<string> {
  if (!ALLOWED_TYPES.includes(file.type)) throw new ApiError(400, "Only JPG, PNG or WEBP images are allowed");
  if (file.size > MAX_UPLOAD_BYTES) throw new ApiError(400, "Image must be 5 MB or smaller");
  const { data: sig } = await apiFetch<{ data: UploadSignature }>("/uploads/sign", { method: "POST", body: {}, auth: true });
  const cloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || sig.cloudName;
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", sig.apiKey);
  form.append("timestamp", String(sig.timestamp));
  form.append("folder", sig.folder);
  form.append("allowed_formats", sig.allowedFormats);
  form.append("signature", sig.signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: "POST", body: form });
  const json = (await res.json()) as { secure_url?: string; error?: { message?: string } };
  if (!res.ok || !json.secure_url) throw new ApiError(res.status, json.error?.message ?? "Image upload failed");
  return json.secure_url;
}

/** Adds Cloudinary delivery transformations (format/quality/width) to a stored URL. */
export function imgUrl(url: string, width = 600): string {
  return url.includes("/upload/") ? url.replace("/upload/", `/upload/f_auto,q_auto,w_${width}/`) : url;
}
