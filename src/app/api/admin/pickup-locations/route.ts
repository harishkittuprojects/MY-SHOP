import { NextResponse } from "next/server";
import { SiteSettingsDB } from "@/lib/db";
import {
  addShiprocketPickupLocation,
  fetchShiprocketPickupLocations,
  isShiprocketConfigured,
} from "@/lib/shiprocket";

export const dynamic = "force-dynamic";

export interface PickupLocation {
  id: string;
  pickup_location: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pin_code: string;
  country: string;
  is_primary: boolean;
  synced_to_shiprocket?: boolean;
  created_at?: string;
}

async function getStoredLocations(): Promise<{ locations: PickupLocation[]; defaultName: string }> {
  const settings = await SiteSettingsDB.getAll();
  let locations: PickupLocation[] = [];
  if (settings?.pickup_locations) {
    try {
      const parsed = JSON.parse(settings.pickup_locations);
      if (Array.isArray(parsed)) locations = parsed;
    } catch {}
  }
  const defaultName = settings?.default_pickup_location || "";
  return { locations, defaultName };
}

async function saveLocations(locations: PickupLocation[], adminName: string) {
  const primary = locations.find((l) => l.is_primary) || locations[0];
  await SiteSettingsDB.updateMany(
    {
      pickup_locations: JSON.stringify(locations),
      default_pickup_location: primary?.pickup_location || "",
    },
    adminName
  );
}

export async function GET() {
  try {
    const { locations, defaultName } = await getStoredLocations();
    const srLocations = await fetchShiprocketPickupLocations();

    const map = new Map<string, PickupLocation>();
    for (const loc of locations) {
      map.set(loc.pickup_location.toLowerCase(), loc);
    }

    for (const sr of srLocations) {
      const key = String(sr.pickup_location || "").toLowerCase();
      if (!key) continue;
      if (!map.has(key)) {
        map.set(key, {
          id: `sr_${sr.id || key}`,
          pickup_location: sr.pickup_location,
          name: sr.name || "Store Manager",
          phone: sr.phone || "",
          email: sr.email || "",
          address: sr.address || "",
          city: sr.city || "",
          state: sr.state || "",
          pin_code: String(sr.pin_code || ""),
          country: sr.country || "India",
          is_primary: defaultName
            ? defaultName.toLowerCase() === key
            : Boolean(sr.is_primary_location),
          synced_to_shiprocket: true,
        });
      } else {
        const existing = map.get(key)!;
        existing.synced_to_shiprocket = true;
      }
    }

    return NextResponse.json({
      success: true,
      shiprocketConfigured: isShiprocketConfigured(),
      locations: Array.from(map.values()),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to load pickup locations" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const adminName = request.headers.get("x-admin-name") || "Admin";

    const pickup_location = String(body.pickup_location || "").trim();
    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").replace(/\D/g, "").slice(-10);
    const email = String(body.email || "").trim();
    const address = String(body.address || "").trim();
    const city = String(body.city || "").trim();
    const state = String(body.state || "").trim();
    const pin_code = String(body.pin_code || "").replace(/\D/g, "").slice(0, 6);
    const is_primary = Boolean(body.is_primary);

    if (!pickup_location || !name || phone.length !== 10 || !address || !city || !state || pin_code.length !== 6) {
      return NextResponse.json(
        { error: "Please fill all required fields (Nickname, Contact Name, 10-digit Phone, Address, City, State, 6-digit Pincode)." },
        { status: 400 }
      );
    }

    const { locations } = await getStoredLocations();
    const cleanedLocations = is_primary
      ? locations.map((l) => ({ ...l, is_primary: false }))
      : [...locations];

    // Sync to Shiprocket if configured
    const srRes = await addShiprocketPickupLocation({
      pickup_location,
      name,
      email: email || "store@myshop.com",
      phone,
      address,
      city,
      state,
      country: "India",
      pin_code,
    });

    const newLoc: PickupLocation = {
      id: `loc_${Date.now()}`,
      pickup_location,
      name,
      phone,
      email: email || "store@myshop.com",
      address,
      city,
      state,
      pin_code,
      country: "India",
      is_primary: is_primary || cleanedLocations.length === 0,
      synced_to_shiprocket: srRes.synced,
      created_at: new Date().toISOString(),
    };

    const existingIdx = cleanedLocations.findIndex(
      (l) => l.pickup_location.toLowerCase() === pickup_location.toLowerCase()
    );
    if (existingIdx >= 0) {
      cleanedLocations[existingIdx] = { ...cleanedLocations[existingIdx], ...newLoc };
    } else {
      cleanedLocations.unshift(newLoc);
    }

    await saveLocations(cleanedLocations, adminName);

    return NextResponse.json({
      success: true,
      location: newLoc,
      shiprocketSynced: srRes.synced,
      shiprocketMessage: srRes.message,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to save pickup location" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const { id, pickup_location } = await request.json();
    const adminName = request.headers.get("x-admin-name") || "Admin";
    const { locations } = await getStoredLocations();

    const updated = locations.map((l) => ({
      ...l,
      is_primary: l.id === id || l.pickup_location === pickup_location,
    }));

    await saveLocations(updated, adminName);
    return NextResponse.json({ success: true, locations: updated });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to update primary pickup location" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Location id is required" }, { status: 400 });
    }
    const adminName = request.headers.get("x-admin-name") || "Admin";
    const { locations } = await getStoredLocations();
    const remaining = locations.filter((l) => l.id !== id);
    if (remaining.length > 0 && !remaining.some((l) => l.is_primary)) {
      remaining[0].is_primary = true;
    }
    await saveLocations(remaining, adminName);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to delete pickup location" },
      { status: 500 }
    );
  }
}
