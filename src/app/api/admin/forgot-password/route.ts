import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import jwt from "jsonwebtoken";
import { cookies } from "next/headers";
import { AdminUsersDB } from "@/lib/db";

const JWT_SECRET = process.env.JWT_SECRET || "fallback-secret-for-dev-only-change-this";
const RESET_OTP_EXPIRY_MINUTES = 15;

function createTransporter() {
  const user = process.env.SMTP_USER;
  const pass = (process.env.SMTP_PASSWORD || "").replace(/\s+/g, "");
  if (!user || !pass) {
    throw new Error("SMTP credentials (SMTP_USER / SMTP_PASSWORD) are not configured.");
  }
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: parseInt(process.env.SMTP_PORT || "587"),
    secure: process.env.SMTP_PORT === "465",
    auth: { user, pass },
  });
}

// POST: Send 6-digit password reset OTP to admin email via Nodemailer
export async function POST(request: Request) {
  try {
    const { email } = await request.json();
    const cleanEmail = String(email || "").toLowerCase().trim();

    if (!cleanEmail || !/\S+@\S+\.\S+/.test(cleanEmail)) {
      return NextResponse.json({ error: "Please enter a valid admin email address." }, { status: 400 });
    }

    const admin = await AdminUsersDB.findByEmail(cleanEmail);
    if (!admin) {
      return NextResponse.json({ error: "No active admin account found with that email." }, { status: 404 });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // Store signed reset OTP token in HttpOnly cookie
    const resetToken = jwt.sign(
      { email: cleanEmail, otp },
      JWT_SECRET,
      { expiresIn: `${RESET_OTP_EXPIRY_MINUTES}m` }
    );
    const cookieStore = await cookies();
    cookieStore.set("admin_reset_token", resetToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: RESET_OTP_EXPIRY_MINUTES * 60,
      path: "/",
    });

    // If admin account uses placeholder admin@example.com, deliver OTP to the configured store Gmail inbox
    const smtpUser = process.env.SMTP_USER || "";
    const recipientEmail = cleanEmail.endsWith("@example.com") && smtpUser ? smtpUser : cleanEmail;

    const transporter = createTransporter();
    await transporter.sendMail({
      from: process.env.SMTP_FROM || `"MY SHOP Admin" <${smtpUser}>`,
      to: recipientEmail,
      subject: "Admin Password Reset Code - MY SHOP",
      text: `Your MY SHOP Admin password reset OTP is: ${otp}. It expires in ${RESET_OTP_EXPIRY_MINUTES} minutes.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px;">
          <h2 style="color: #0f172a; margin-bottom: 8px;">MY SHOP Admin Password Reset</h2>
          <p style="color: #475569; font-size: 14px;">We received a request to reset the password for <strong>${cleanEmail}</strong>.</p>
          <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; padding: 16px; text-align: center; margin: 20px 0;">
            <span style="font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #065f46;">${otp}</span>
          </div>
          <p style="color: #64748b; font-size: 12px;">This code expires in ${RESET_OTP_EXPIRY_MINUTES} minutes. If you didn't request this, you can safely ignore this email.</p>
        </div>
      `,
    });

    return NextResponse.json({
      success: true,
      sentTo: recipientEmail,
      message: `Reset OTP sent to ${recipientEmail}`,
    });
  } catch (error: any) {
    console.error("Admin Forgot Password Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to send reset email" },
      { status: 500 }
    );
  }
}

// PATCH: Verify OTP and update admin password in Supabase
export async function PATCH(request: Request) {
  try {
    const { email, otp, newPassword } = await request.json();
    const cleanEmail = String(email || "").toLowerCase().trim();
    const cleanOtp = String(otp || "").trim();

    if (!cleanEmail || !cleanOtp || !newPassword || newPassword.length < 4) {
      return NextResponse.json(
        { error: "Email, 6-digit OTP, and a new password (min 4 characters) are required." },
        { status: 400 }
      );
    }

    const cookieStore = await cookies();
    const token = cookieStore.get("admin_reset_token")?.value;
    if (!token) {
      return NextResponse.json({ error: "Reset session expired. Please request a new OTP." }, { status: 400 });
    }

    let decoded: { email: string; otp: string };
    try {
      decoded = jwt.verify(token, JWT_SECRET) as { email: string; otp: string };
    } catch {
      return NextResponse.json({ error: "Reset OTP expired or invalid. Please request a new one." }, { status: 400 });
    }

    if (decoded.email !== cleanEmail || decoded.otp !== cleanOtp) {
      return NextResponse.json({ error: "Invalid OTP code. Please check your email and try again." }, { status: 400 });
    }

    await AdminUsersDB.resetPasswordByEmail(cleanEmail, newPassword);
    cookieStore.delete("admin_reset_token");

    return NextResponse.json({
      success: true,
      message: "Admin password updated successfully! You can now sign in with your new password.",
    });
  } catch (error: any) {
    console.error("Admin Reset Password Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to reset password" },
      { status: 500 }
    );
  }
}
