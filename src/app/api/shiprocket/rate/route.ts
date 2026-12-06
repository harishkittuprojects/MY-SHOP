import { NextResponse } from "next/server";
import {
  checkShiprocketRate,
  computeCartChargeableWeight,
  isShiprocketConfigured,
} from "@/lib/shiprocket";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const deliveryPincode = String(body.deliveryPincode || "").replace(/\D/g, "").slice(0, 6);
    const items = Array.isArray(body.items) ? body.items : [];
    const paymentMethod = String(body.paymentMethod || "");
    const isCod =
      paymentMethod.toLowerCase().includes("cod") ||
      paymentMethod.toLowerCase().includes("cash");

    if (deliveryPincode.length !== 6) {
      return NextResponse.json(
        { success: false, error: "Valid 6-digit delivery pincode is required" },
        { status: 400 }
      );
    }

    const weightInfo = await computeCartChargeableWeight(items);

    if (!isShiprocketConfigured()) {
      return NextResponse.json({
        success: false,
        fallback: true,
        weightInfo,
        message: "Shiprocket credentials not configured; using default store delivery fee.",
      });
    }

    const rateResult = await checkShiprocketRate({
      deliveryPincode,
      weight: weightInfo.chargeableWeight,
      cod: isCod,
    });

    return NextResponse.json({
      success: rateResult.serviceable,
      ...rateResult,
      weightInfo,
    });
  } catch (error: any) {
    console.warn("Shiprocket rate lookup warning:", error?.message);
    return NextResponse.json({
      success: false,
      fallback: true,
      error: error?.message || "Rate lookup failed",
    });
  }
}
