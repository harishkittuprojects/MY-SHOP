import { ProductsDB, SiteSettingsDB } from "./db";

const SHIPROCKET_BASE = "https://apiv2.shiprocket.in/v1/external";

const globalSr = globalThis as any;

export interface ShiprocketMeta {
  sr_order_id?: number | string;
  shipment_id?: number | string;
  awb_code?: string;
  courier_name?: string;
  status?: string;
  tracking_url?: string;
  pushed_at?: string;
}

/**
 * Parse Shiprocket metadata stored inside an order's `notes` column.
 */
export function parseShiprocketMeta(notes?: string | null): ShiprocketMeta | null {
  if (!notes) return null;
  const match = notes.match(/\[SHIPROCKET:(.*?)\]/);
  if (!match || !match[1]) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

/**
 * Embed Shiprocket metadata into an order's `notes` column without overwriting user notes.
 */
export function attachShiprocketMeta(existingNotes: string | null | undefined, meta: ShiprocketMeta): string {
  const cleaned = (existingNotes || "").replace(/\[SHIPROCKET:.*?\]/g, "").trim();
  const tag = `[SHIPROCKET:${JSON.stringify(meta)}]`;
  return cleaned ? `${cleaned}\n${tag}` : tag;
}

export function isShiprocketConfigured(): boolean {
  return Boolean(process.env.SHIPROCKET_EMAIL && process.env.SHIPROCKET_PASSWORD);
}

/**
 * Authenticate with Shiprocket and cache token for 9 days (tokens are valid for 10 days).
 */
export async function getShiprocketToken(): Promise<string> {
  const email = process.env.SHIPROCKET_EMAIL;
  const password = process.env.SHIPROCKET_PASSWORD;

  if (!email || !password) {
    throw new Error("Shiprocket credentials (SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD) are not configured in environment variables.");
  }

  const cached = globalSr.__shiprocketTokenCache;
  if (cached && cached.token && cached.expiresAt > Date.now()) {
    return cached.token;
  }

  const res = await fetch(`${SHIPROCKET_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.token) {
    throw new Error(data?.message || "Shiprocket authentication failed. Check SHIPROCKET_EMAIL & SHIPROCKET_PASSWORD.");
  }

  globalSr.__shiprocketTokenCache = {
    token: data.token,
    expiresAt: Date.now() + 9 * 24 * 60 * 60 * 1000,
  };

  return data.token;
}

/**
 * Fetch all pickup locations from Shiprocket.
 */
export async function fetchShiprocketPickupLocations(): Promise<any[]> {
  if (!isShiprocketConfigured()) return [];
  try {
    const token = await getShiprocketToken();
    const res = await fetch(`${SHIPROCKET_BASE}/settings/company/pickup`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      const list = data?.data?.shipping_address;
      return Array.isArray(list) ? list : [];
    }
  } catch {
    // ignore
  }
  return [];
}

/**
 * Register a new pickup address in Shiprocket.
 */
export async function addShiprocketPickupLocation(loc: {
  pickup_location: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  country?: string;
  pin_code: string;
}): Promise<{ synced: boolean; message?: string }> {
  if (!isShiprocketConfigured()) {
    return { synced: false, message: "Shiprocket credentials not configured in environment" };
  }
  try {
    const token = await getShiprocketToken();
    const res = await fetch(`${SHIPROCKET_BASE}/settings/company/addpickup`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        pickup_location: loc.pickup_location,
        name: loc.name,
        email: loc.email,
        phone: String(loc.phone).replace(/\D/g, "").slice(-10),
        address: loc.address,
        address_2: "",
        city: loc.city,
        state: loc.state,
        country: loc.country || "India",
        pin_code: loc.pin_code,
      }),
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.success !== false) {
      return { synced: true };
    }
    return { synced: false, message: data?.message || "Shiprocket pickup sync warning" };
  } catch (err: any) {
    return { synced: false, message: err?.message || "Shiprocket pickup sync error" };
  }
}

/**
 * Fetch the primary pickup location configured in Admin Panel first, then Shiprocket/env.
 */
async function resolvePickupLocation(token: string): Promise<string> {
  // 1. Always prioritize the Primary Pickup Location set in Admin Panel -> Pickup Locations
  try {
    const settings = await SiteSettingsDB.getAll();
    let adminPrimary: any = null;
    if (settings?.pickup_locations) {
      const parsed = JSON.parse(settings.pickup_locations);
      if (Array.isArray(parsed) && parsed.length > 0) {
        adminPrimary = parsed.find((p: any) => p.is_primary) || parsed[0];
      }
    }

    const chosenName = settings?.default_pickup_location || adminPrimary?.pickup_location;
    if (chosenName) {
      // Ensure this Admin pickup location exists in Shiprocket
      if (adminPrimary && !adminPrimary.synced_to_shiprocket) {
        await addShiprocketPickupLocation(adminPrimary).catch(() => {});
      }
      return chosenName;
    }
  } catch {
    // ignore settings lookup error
  }

  // 2. Fallback to env variable if no pickup location is saved in Admin Panel
  if (process.env.SHIPROCKET_PICKUP_LOCATION) {
    return process.env.SHIPROCKET_PICKUP_LOCATION;
  }

  // 3. Fallback to Shiprocket's primary pickup address
  try {
    const res = await fetch(`${SHIPROCKET_BASE}/settings/company/pickup`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      const locations = data?.data?.shipping_address;
      if (Array.isArray(locations) && locations.length > 0) {
        const primary = locations.find((l: any) => l.is_primary_location) || locations[0];
        if (primary?.pickup_location) return primary.pickup_location;
      }
    }
  } catch {
    // Fallback to Primary
  }
  return "Primary";
}

/**
 * Create an adhoc order in Shiprocket from a store order record.
 */
export async function createShiprocketOrder(order: any): Promise<ShiprocketMeta> {
  const token = await getShiprocketToken();
  const pickupLocation = await resolvePickupLocation(token);

  const rawAddress = String(order.shipping_address || "Store Pickup").replace(/\(Map:.*?\)/g, "").trim();
  const pinMatch = rawAddress.match(/\b(\d{6})\b/);
  const pincode = pinMatch ? pinMatch[1] : "500001";

  const nameParts = String(order.customer_name || "Customer").trim().split(/\s+/);
  const firstName = nameParts[0] || "Customer";
  const lastName = nameParts.slice(1).join(" ") || ".";

  const phoneDigits = String(order.customer_phone || "9876543210").replace(/\D/g, "").slice(-10) || "9876543210";
  const email = (order.customer_email && /\S+@\S+\.\S+/.test(order.customer_email))
    ? order.customer_email
    : "customer@myshop.local";

  const isCod = String(order.payment_method || "").toLowerCase().includes("cod") ||
    String(order.payment_method || "").toLowerCase().includes("cash");

  const items = Array.isArray(order.items) && order.items.length > 0
    ? order.items.map((item: any, idx: number) => ({
        name: String(item.name || `Product ${idx + 1}`).slice(0, 120),
        sku: String(item.sku || item.product_id || item.id || `SKU-${idx + 1}`).slice(0, 50),
        units: Number(item.quantity) || 1,
        selling_price: Math.max(1, Math.round(Number(item.price) || 0)),
        discount: 0,
        tax: 0,
        hsn: 8517,
      }))
    : [
        {
          name: `Order #${order.id}`,
          sku: `ORD-${order.id}`,
          units: 1,
          selling_price: Math.max(1, Math.round(Number(order.total_amount) || 1)),
          discount: 0,
          tax: 0,
          hsn: 8517,
        },
      ];

  // Compute real total weight & package dimensions from ordered products
  let totalWeight = 0;
  let maxLength = 0;
  let maxBreadth = 0;
  let totalHeight = 0;

  for (const item of items) {
    const qty = Number(item.units) || 1;
    let pWeight = 0.5;
    let pLength = 18;
    let pBreadth = 12;
    let pHeight = 6;

    try {
      const prod = await ProductsDB.getById(String(item.sku || ""));
      if (prod) {
        if (Number(prod.weight) > 0) pWeight = Number(prod.weight);
        if (Number(prod.length) > 0) pLength = Number(prod.length);
        if (Number(prod.breadth) > 0) pBreadth = Number(prod.breadth);
        if (Number(prod.height) > 0) pHeight = Number(prod.height);
      }
    } catch {
      // use defaults
    }

    totalWeight += pWeight * qty;
    maxLength = Math.max(maxLength, pLength);
    maxBreadth = Math.max(maxBreadth, pBreadth);
    totalHeight += pHeight * qty;
  }

  const createdDate = order.created_at ? new Date(order.created_at) : new Date();
  const formattedDate = `${createdDate.getFullYear()}-${String(createdDate.getMonth() + 1).padStart(2, "0")}-${String(createdDate.getDate()).padStart(2, "0")} ${String(createdDate.getHours()).padStart(2, "0")}:${String(createdDate.getMinutes()).padStart(2, "0")}`;

  const payload = {
    order_id: String(order.id),
    order_date: formattedDate,
    pickup_location: pickupLocation,
    billing_customer_name: firstName,
    billing_last_name: lastName,
    billing_address: rawAddress.slice(0, 190) || "Hyderabad",
    billing_city: "Hyderabad",
    billing_pincode: pincode,
    billing_state: "Telangana",
    billing_country: "India",
    billing_email: email,
    billing_phone: phoneDigits,
    shipping_is_billing: true,
    order_items: items,
    payment_method: isCod ? "COD" : "Prepaid",
    shipping_charges: Number(order.delivery_fee) || 0,
    total_discount: Number(order.discount_amount) || 0,
    sub_total: Math.max(1, Math.round(Number(order.total_amount) || 1)),
    length: Math.max(1, Number(maxLength.toFixed(2)) || 18),
    breadth: Math.max(1, Number(maxBreadth.toFixed(2)) || 12),
    height: Math.max(1, Number(totalHeight.toFixed(2)) || 6),
    weight: Math.max(0.1, Number(totalWeight.toFixed(2)) || 0.5),
  };

  const res = await fetch(`${SHIPROCKET_BASE}/orders/create/adhoc`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.order_id) {
    const errMsg = data?.message || (data?.errors ? JSON.stringify(data.errors) : "Failed to create Shiprocket order");
    throw new Error(errMsg);
  }

  return {
    sr_order_id: data.order_id,
    shipment_id: data.shipment_id,
    awb_code: data.awb_code || "",
    courier_name: data.courier_name || "",
    status: data.status || "NEW",
    tracking_url: data.shipment_id ? `https://shiprocket.co/tracking/${data.awb_code || data.shipment_id}` : "",
    pushed_at: new Date().toISOString(),
  };
}

/**
 * Fetch live shipment tracking from Shiprocket.
 */
export async function trackShiprocketShipment(shipmentId: string | number) {
  const token = await getShiprocketToken();
  const res = await fetch(`${SHIPROCKET_BASE}/courier/track/shipment/${shipmentId}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || "Failed to fetch Shiprocket tracking");
  }
  return data;
}

/**
 * Get the Primary Pickup Location's 6-digit pincode from Admin Panel or Shiprocket.
 */
export async function getPrimaryPickupPincode(): Promise<string> {
  try {
    const settings = await SiteSettingsDB.getAll();
    if (settings?.pickup_locations) {
      const parsed = JSON.parse(settings.pickup_locations);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const primary = parsed.find((p: any) => p.is_primary) || parsed[0];
        if (primary?.pin_code && /^\d{6}$/.test(String(primary.pin_code))) {
          return String(primary.pin_code);
        }
      }
    }
  } catch {
    // ignore
  }

  try {
    const srLocations = await fetchShiprocketPickupLocations();
    if (srLocations.length > 0) {
      const primary = srLocations.find((l: any) => l.is_primary_location) || srLocations[0];
      if (primary?.pin_code && /^\d{6}$/.test(String(primary.pin_code))) {
        return String(primary.pin_code);
      }
    }
  } catch {
    // ignore
  }

  return "500001";
}

/**
 * Compute chargeable weight (max of dead weight & volumetric weight) from cart items.
 */
export async function computeCartChargeableWeight(items: any[]): Promise<{
  deadWeight: number;
  volumetricWeight: number;
  chargeableWeight: number;
}> {
  let deadWeight = 0;
  let maxLength = 0;
  let maxBreadth = 0;
  let totalHeight = 0;

  for (const item of items || []) {
    const qty = Number(item.quantity || item.units) || 1;
    let pWeight = 0.5;
    let pLength = 18;
    let pBreadth = 12;
    let pHeight = 6;

    try {
      const prod = await ProductsDB.getById(String(item.product_id || item.id || item.sku || ""));
      if (prod) {
        if (Number(prod.weight) > 0) pWeight = Number(prod.weight);
        if (Number(prod.length) > 0) pLength = Number(prod.length);
        if (Number(prod.breadth) > 0) pBreadth = Number(prod.breadth);
        if (Number(prod.height) > 0) pHeight = Number(prod.height);
      }
    } catch {
      // use defaults
    }

    deadWeight += pWeight * qty;
    maxLength = Math.max(maxLength, pLength);
    maxBreadth = Math.max(maxBreadth, pBreadth);
    totalHeight += pHeight * qty;
  }

  const volumetricWeight = (maxLength * maxBreadth * totalHeight) / 5000;
  const chargeableWeight = Math.max(0.5, Number(Math.max(deadWeight, volumetricWeight).toFixed(2)));
  return {
    deadWeight: Number(deadWeight.toFixed(2)),
    volumetricWeight: Number(volumetricWeight.toFixed(2)),
    chargeableWeight,
  };
}

/**
 * Fetch live Shiprocket courier rate by delivery pincode & weight.
 */
export async function checkShiprocketRate(params: {
  deliveryPincode: string;
  weight: number;
  cod: boolean;
}) {
  const token = await getShiprocketToken();
  const pickupPincode = await getPrimaryPickupPincode();
  const weightVal = Math.max(0.5, Number(params.weight) || 0.5);

  const url = `${SHIPROCKET_BASE}/courier/serviceability/?pickup_postcode=${encodeURIComponent(
    pickupPincode
  )}&delivery_postcode=${encodeURIComponent(params.deliveryPincode)}&weight=${weightVal}&cod=${
    params.cod ? 1 : 0
  }`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });

  const json = await res.json().catch(() => ({}));
  const couriers = json?.data?.available_courier_companies;

  if (!res.ok || !Array.isArray(couriers) || couriers.length === 0) {
    return {
      serviceable: false,
      pickupPincode,
      deliveryPincode: params.deliveryPincode,
      message: json?.message || "No Shiprocket couriers available for this pincode",
    };
  }

  // Pick recommended or lowest rate courier
  const sorted = [...couriers].sort((a: any, b: any) => Number(a.rate || 9999) - Number(b.rate || 9999));
  const best = sorted[0];

  return {
    serviceable: true,
    pickupPincode,
    deliveryPincode: params.deliveryPincode,
    weight: weightVal,
    rate: Math.ceil(Number(best.rate) || 0),
    courier_name: best.courier_name || "Shiprocket Standard",
    etd: best.etd || (best.estimated_delivery_days ? `${best.estimated_delivery_days} days` : "3-5 days"),
  };
}
