import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(request: NextRequest) {
  const authorization = request.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) {
    return NextResponse.json({ error: "請先登入管理員。" }, { status: 401, headers: HEADERS });
  }

  let adminId: string;
  try {
    adminId = (await adminAuth.verifyIdToken(authorization.slice(7), true)).uid;
  } catch {
    return NextResponse.json({ error: "登入已失效，請重新登入。" }, { status: 401, headers: HEADERS });
  }

  // Never read classes from a different Firebase project than the browser uses.
  if (!process.env.FIREBASE_ADMIN_PROJECT_ID ||
      process.env.FIREBASE_ADMIN_PROJECT_ID !== process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) {
    return NextResponse.json({ error: "課程讀取設定不一致，請聯絡系統管理員。" }, { status: 503, headers: HEADERS });
  }

  try {
    const profile = await adminDb.collection("users").doc(adminId).get();
    if (!profile.exists || profile.data()?.role !== "admin") {
      return NextResponse.json({ error: "沒有管理員操作權限。" }, { status: 403, headers: HEADERS });
    }

    const snapshot = await adminDb.collection("classes").get();
    const classes = snapshot.docs.map((item) => {
      const data = item.data();
      return {
        id: item.id,
        courseName: String(data.courseName ?? ""),
        location: String(data.location ?? ""),
        startTimeMillis: typeof data.startTime?.toMillis === "function" ? data.startTime.toMillis() : null,
        endTimeMillis: typeof data.endTime?.toMillis === "function" ? data.endTime.toMillis() : null,
        pointsRequired: Number(data.pointsRequired ?? 0),
        capacity: Number(data.capacity ?? 0),
        bookedCount: Number(data.bookedCount ?? 0),
        status: String(data.status ?? ""),
        allowMonthlyBooking: Boolean(data.allowMonthlyBooking ?? false),
      };
    });

    return NextResponse.json({ classes, count: classes.length }, { headers: HEADERS });
  } catch (error) {
    console.error("管理員讀取課程資料失敗", error instanceof Error ? error.name : "Unknown");
    return NextResponse.json({ error: "無法從 Firebase 取得課程，請稍後再試。" }, { status: 503, headers: HEADERS });
  }
}
