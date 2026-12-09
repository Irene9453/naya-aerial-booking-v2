import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebaseAdmin";

export const runtime = "nodejs";

// An email action link is a bearer credential. Never log, store, or send it to
// any other address. Only admins may generate it for a known student account.
export async function POST(request: NextRequest) {
  const authorization = request.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) {
    return NextResponse.json({ error: "請先登入管理員。" }, { status: 401 });
  }

  let adminId: string;
  try {
    adminId = (await adminAuth.verifyIdToken(authorization.slice(7), true)).uid;
  } catch {
    return NextResponse.json({ error: "登入已失效，請重新登入。" }, { status: 401 });
  }

  // Check the admin role before doing any account lookup.
  try {
    const admin = await adminDb.collection("users").doc(adminId).get();
    if (!admin.exists || admin.data()?.role !== "admin") {
      return NextResponse.json({ error: "沒有管理員操作權限。" }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "暫時無法確認管理員權限。" }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "請求格式不正確。" }, { status: 400 });
  }

  const studentId = body && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>).studentId : undefined;
  if (typeof studentId !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(studentId)) {
    return NextResponse.json({ error: "請選擇有效的學生會員。" }, { status: 400 });
  }

  try {
    const student = await adminDb.collection("users").doc(studentId).get();
    if (!student.exists || student.data()?.role !== "student") {
      return NextResponse.json({ error: "找不到學生會員。" }, { status: 404 });
    }

    const account = await adminAuth.getUser(studentId);
    const email = account.email?.trim().toLowerCase() ?? "";
    const profileEmail = String(student.data()?.email ?? "").trim().toLowerCase();
    if (!email || !profileEmail || email !== profileEmail || account.disabled) {
      return NextResponse.json({
        error: "Firebase 登記信箱與會員資料不一致，或帳號已停用；請先確認帳號。",
      }, { status: 409 });
    }
    if (account.emailVerified) {
      return NextResponse.json({ error: "此學生的 Email 已完成驗證，不需要產生連結。" }, { status: 409 });
    }

    const verificationUrl = await adminAuth.generateEmailVerificationLink(email);
    return NextResponse.json(
      { success: true, email, verificationUrl },
      { headers: { "Cache-Control": "no-store", "Pragma": "no-cache", "Referrer-Policy": "no-referrer" } }
    );
  } catch (error) {
    // Avoid exposing Firebase account details or link tokens through logs.
    console.error("管理員產生 Email 驗證連結失敗", error instanceof Error ? error.name : "Unknown");
    return NextResponse.json(
      { error: "產生驗證連結失敗，請確認 Firebase Email 驗證設定後重試。" },
      { status: 500 }
    );
  }
}
