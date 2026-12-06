import { NextResponse } from "next/server";
import { trackShiprocketShipment } from "@/lib/shiprocket";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const shipmentId = searchParams.get("shipmentId");
  if (!shipmentId) {
    return NextResponse.json({ error: "shipmentId is required" }, { status: 400 });
  }

  try {
    const tracking = await trackShiprocketShipment(shipmentId);
    return NextResponse.json({ success: true, tracking });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Tracking unavailable" },
      { status: 500 }
    );
  }
}
