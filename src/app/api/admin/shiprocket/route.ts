import { NextResponse } from "next/server";
import { OrdersDB, logActivity } from "@/lib/db";
import { supabase } from "@/lib/supabase";
import {
  attachShiprocketMeta,
  createShiprocketOrder,
  isShiprocketConfigured,
  parseShiprocketMeta,
  trackShiprocketShipment,
} from "@/lib/shiprocket";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const shipmentId = searchParams.get("shipmentId");

  if (!shipmentId) {
    return NextResponse.json({
      configured: isShiprocketConfigured(),
    });
  }

  try {
    const tracking = await trackShiprocketShipment(shipmentId);
    return NextResponse.json({ success: true, tracking });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to track shipment" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const { orderId } = await request.json();
    if (!orderId) {
      return NextResponse.json({ error: "orderId is required" }, { status: 400 });
    }

    if (!isShiprocketConfigured()) {
      return NextResponse.json(
        {
          error:
            "Shiprocket credentials are not set. Add SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD in Vercel Environment Variables (or .env.local).",
        },
        { status: 400 }
      );
    }

    const order = await OrdersDB.getById(orderId);
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const existingMeta = parseShiprocketMeta(order.notes);
    if (existingMeta?.sr_order_id) {
      return NextResponse.json({
        success: true,
        alreadyPushed: true,
        shiprocket: existingMeta,
      });
    }

    const shiprocketMeta = await createShiprocketOrder(order);
    const updatedNotes = attachShiprocketMeta(order.notes, shiprocketMeta);

    // Save Shiprocket metadata to Supabase & mark order as confirmed if still pending
    const nextStatus =
      (order.order_status || "").toLowerCase() === "pending" ? "confirmed" : order.order_status;

    try {
      await supabase
        .from("orders")
        .update({
          notes: updatedNotes,
          order_status: nextStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("id", orderId);
    } catch (e) {
      console.warn("Supabase notes update warning:", e);
    }

    const adminName = request.headers.get("x-admin-name") || "Admin";
    await logActivity({
      admin_name: adminName,
      action: "shiprocket_push",
      entity_type: "order",
      entity_id: orderId,
      details: shiprocketMeta,
    });

    return NextResponse.json({
      success: true,
      shiprocket: shiprocketMeta,
      notes: updatedNotes,
      order_status: nextStatus,
    });
  } catch (error: any) {
    console.error("Shiprocket push error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to push order to Shiprocket" },
      { status: 500 }
    );
  }
}
