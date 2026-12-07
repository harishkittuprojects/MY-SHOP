"use server";

import mysql from "@/lib/mysql";
import nodemailer from "nodemailer";
import jwt from "jsonwebtoken";
import { cookies } from "next/headers";
import { CustomersDB } from "@/lib/db";

const JWT_SECRET = process.env.JWT_SECRET || "fallback-secret-for-dev-only-change-this";
const OTP_EXPIRY_MINUTES = 10;

function createSmtpTransporter() {
  const user = process.env.SMTP_USER || "";
  const pass = (process.env.SMTP_PASSWORD || "").replace(/\s+/g, "");
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: parseInt(process.env.SMTP_PORT || "587"),
    secure: process.env.SMTP_PORT === "465",
    auth: { user, pass },
  });
}

export async function directGuestLoginAction(name: string = "Rahul Sharma", email: string = "rahul.sharma@example.com", phone: string = "+919876543210") {
  try {
    const customerName = name || "Rahul Sharma";
    const customerEmail = email || "rahul.sharma@example.com";
    const customerPhone = phone || "+919876543210";

    const token = jwt.sign(
      { email: customerEmail, phone: customerPhone, sub: customerEmail, name: customerName },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    const cookieStore = await cookies();
    cookieStore.set("auth_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60, // 7 days
      path: "/",
    });

    try {
      await mysql.query(
        "INSERT INTO users (email, phone, full_name, role) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), phone = VALUES(phone)",
        [customerEmail, customerPhone, customerName, "customer"]
      );
    } catch {
      // Local fallback
    }

    try {
      await CustomersDB.upsertUser({ name: customerName, email: customerEmail, phone: customerPhone });
    } catch {
      // fallback
    }

    return { success: true, email: customerEmail, name: customerName, phone: customerPhone };
  } catch (error: any) {
    console.error("Direct login error:", error);
    return { success: false, error: error.message || "Failed to login directly" };
  }
}

export async function phoneLoginAction(phone: string, name?: string) {
  try {
    const cleanPhone = phone.replace(/\D/g, "").slice(-10);
    if (cleanPhone.length !== 10) {
      return { success: false, error: "Please enter a valid 10-digit mobile number" };
    }
    const formattedPhone = `+91${cleanPhone}`;
    const isDemoPhone = cleanPhone === "9876543210";
    const customerName = name || (isDemoPhone ? "Rahul Sharma" : `Customer ${cleanPhone.slice(-4)}`);
    const userIdentifier = isDemoPhone ? "rahul.sharma@example.com" : `${formattedPhone}@myshop.local`;
    
    try {
      await mysql.query(
        "INSERT INTO users (email, phone, full_name, role) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), phone = VALUES(phone)",
        [userIdentifier, formattedPhone, customerName, "customer"]
      );
    } catch (dbErr) {
      // Local fallback
    }

    const token = jwt.sign(
      { email: userIdentifier, phone: formattedPhone, sub: formattedPhone, name: customerName },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    const cookieStore = await cookies();
    cookieStore.set("auth_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60,
      path: "/",
    });

    try {
      await CustomersDB.upsertUser({ name: customerName, email: userIdentifier, phone: formattedPhone });
    } catch {
      // fallback
    }

    return { success: true, phone: formattedPhone, name: customerName };
  } catch (error: any) {
    console.error("Phone login error:", error);
    return { success: false, error: error.message || "Failed to log in with phone" };
  }
}

export async function sendOtpAction(email: string, phone?: string) {
  try {
    const cleanEmail = (email || "").trim().toLowerCase();
    if (!cleanEmail || !/\S+@\S+\.\S+/.test(cleanEmail)) {
      return { success: false, error: "Please enter a valid email address" };
    }

    const cleanPhoneDigits = (phone || "").replace(/\D/g, "").slice(-10);
    const formattedPhone = cleanPhoneDigits.length === 10 ? `+91${cleanPhoneDigits}` : "";

    // Generate 6-digit Email OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    // Store signed OTP token in HttpOnly cookie so verification works across serverless instances
    const otpToken = jwt.sign(
      { email: cleanEmail, phone: formattedPhone, otp },
      JWT_SECRET,
      { expiresIn: `${OTP_EXPIRY_MINUTES}m` }
    );
    const cookieStore = await cookies();
    cookieStore.set("otp_token", otpToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: OTP_EXPIRY_MINUTES * 60,
      path: "/",
    });

    // Save to MySQL if available
    try {
      await mysql.insert("otps", {
        email: cleanEmail,
        code: otp,
        expires_at: expiresAt.toISOString().slice(0, 19).replace('T', ' ')
      });
    } catch (dbErr) {
      console.warn("DB insert for OTP skipped (local mode)", dbErr);
    }

    // Send Email OTP if real SMTP credentials are configured
    const smtpUser = process.env.SMTP_USER || "";
    const smtpPass = (process.env.SMTP_PASSWORD || "").replace(/\s+/g, "");
    const hasRealSmtp =
      Boolean(smtpUser && smtpPass) &&
      smtpUser !== "your_email@gmail.com" &&
      smtpPass !== "your_app_password";

    let emailSent = false;
    if (hasRealSmtp) {
      const transporter = createSmtpTransporter();
      await transporter.sendMail({
        from: process.env.SMTP_FROM || `"MY SHOP" <${smtpUser}>`,
        to: cleanEmail,
        subject: "Your Sign-In OTP Code - MY SHOP",
        text: `Your MY SHOP verification OTP is: ${otp}. It expires in ${OTP_EXPIRY_MINUTES} minutes.`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px;">
            <h2 style="color: #0f172a; margin-bottom: 8px;">Welcome to MY SHOP</h2>
            <p style="color: #475569; font-size: 14px;">Use this verification code to sign in to your account:</p>
            <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; padding: 16px; text-align: center; margin: 20px 0;">
              <span style="font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #065f46;">${otp}</span>
            </div>
            <p style="color: #64748b; font-size: 12px;">This code will expire in ${OTP_EXPIRY_MINUTES} minutes. If you didn't request this, you can safely ignore this email.</p>
          </div>
        `,
      });
      emailSent = true;
    }

    return {
      success: true,
      emailSent,
      previewOtp: emailSent ? undefined : otp,
    };
  } catch (error: any) {
    console.error("OTP send error:", error);
    return { success: false, error: error.message || "Failed to send Email OTP" };
  }
}

export async function verifyOtpAction(email: string, code: string, phone?: string) {
  try {
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanCode = (code || "").trim();
    if (!cleanEmail || !cleanCode) {
      return { success: false, error: "Email and verification code are required" };
    }

    const cookieStore = await cookies();
    const otpCookie = cookieStore.get("otp_token")?.value;

    const isDemo = cleanEmail === "rahul.sharma@example.com" || cleanEmail === "customer@example.com";
    let isValid = isDemo && cleanCode === "1234";
    let tokenPhone = "";

    if (!isValid && otpCookie) {
      try {
        const decodedOtp = jwt.verify(otpCookie, JWT_SECRET) as {
          email: string;
          phone?: string;
          otp: string;
        };
        if (decodedOtp.email === cleanEmail && decodedOtp.otp === cleanCode) {
          isValid = true;
          tokenPhone = decodedOtp.phone || "";
        }
      } catch {
        // Expired or invalid otp_token
      }
    }

    if (!isValid) {
      return { success: false, error: "Invalid or expired Email OTP. Please check and try again." };
    }

    // Clear used OTP cookie
    cookieStore.delete("otp_token");

    const cleanPhoneDigits = (phone || tokenPhone || "").replace(/\D/g, "").slice(-10);
    const formattedPhone = cleanPhoneDigits.length === 10
      ? `+91${cleanPhoneDigits}`
      : (isDemo ? "+919876543210" : tokenPhone);

    const name = isDemo ? "Rahul Sharma" : (cleanEmail.split("@")[0] || "Customer");

    // Create authenticated session JWT with both email and mobile number
    const token = jwt.sign(
      { email: cleanEmail, phone: formattedPhone, sub: cleanEmail, name },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    cookieStore.set("auth_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60, // 7 days
      path: "/",
    });

    try {
      await CustomersDB.upsertUser({ name, email: cleanEmail, phone: formattedPhone });
    } catch {
      // fallback
    }

    return { success: true, email: cleanEmail, phone: formattedPhone, name };
  } catch (error: any) {
    console.error("OTP verify error:", error);
    return { success: false, error: error.message || "Verification failed" };
  }
}

export async function logoutAction() {
  const cookieStore = await cookies();
  cookieStore.delete("auth_token");
  return { success: true };
}

export async function updateProfileNameAction(newName: string) {
  try {
    const trimmedName = (newName || "").trim();
    if (!trimmedName) {
      return { success: false, error: "Name cannot be empty" };
    }

    const cookieStore = await cookies();
    const token = cookieStore.get("auth_token")?.value;
    if (!token) {
      return { success: false, error: "Not authenticated" };
    }

    let decoded: any;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch {
      return { success: false, error: "Invalid session token" };
    }

    // 1. Update in MySQL users table if exists
    try {
      const email = decoded.email;
      const phone = decoded.phone;
      const sub = decoded.sub;
      await mysql.query(
        "UPDATE users SET name = ? WHERE email = ? OR phone = ? OR id = ?",
        [trimmedName, email || "", phone || "", sub || ""]
      );
    } catch (dbErr) {
      console.warn("DB update users fallback:", dbErr);
    }

    // 2. Issue updated JWT token with the new name
    const updatedPayload = {
      ...decoded,
      name: trimmedName,
    };
    delete updatedPayload.exp;
    delete updatedPayload.iat;

    const newToken = jwt.sign(updatedPayload, JWT_SECRET, { expiresIn: "7d" });

    cookieStore.set("auth_token", newToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60,
      path: "/",
    });

    return { success: true, name: trimmedName };
  } catch (error: any) {
    console.error("Update profile name error:", error);
    return { success: false, error: error.message || "Failed to update profile name" };
  }
}

