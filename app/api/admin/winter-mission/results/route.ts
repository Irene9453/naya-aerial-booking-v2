import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebaseAdmin";
import { couponApiUser, couponApiFailure, CouponApiError } from "@/lib/couponApiAuth";

export const runtime = "nodejs";

const asText = (value: unknown) => typeof value === "string" ? value.trim() : "";
const couponStatuses = new Set(["available", "reserved", "used", "expired", "revoked"]);

export async function GET(request: NextRequest) {
  try {
    // Server-side authorization: results must never be exposed to ordinary members.
    const adminId = await couponApiUser(request, true);
    const admin = await adminDb.collection("users").doc(adminId).get();
    if (admin.data()?.role !== "admin") throw new CouponApiError("沒有管理員權限。", 403);

    const attempts = await adminDb.collection("winterMissionAttempts").get();
    const items = await Promise.all(attempts.docs.map(async attempt => {
      const entry = attempt.data();
      const uid = asText(entry.userId) || attempt.id;
      if (!uid || uid !== attempt.id || uid.includes("/")) return null;
      const [member, couponSnapshot] = await Promise.all([
        adminDb.collection("users").doc(uid).get(),
        adminDb.collection("userCoupons").doc("winter_quiz_2026_" + uid).get(),
      ]);
      const profile = member.data();
      const coupon = couponSnapshot.data();
      // A score doesn't establish that a coupon was actually issued: check the entitlement.
      const issued = couponSnapshot.exists && coupon?.userId === uid &&
        coupon?.source === "winter_mission_quiz" && coupon?.discountType === "percentage";
      const recordedStatus = issued && couponStatuses.has(coupon?.status) ? String(coupon?.status) : "unknown";
      const status = recordedStatus === "available" && Number.isSafeInteger(coupon?.expiresAtMillis) &&
        Number(coupon?.expiresAtMillis) <= Date.now() ? "expired" : recordedStatus;
      return {
        userId: uid,
        studentName: asText(profile?.name) || asText(profile?.displayName) ||
          asText(profile?.nickname) || "未設定姓名",
        email: asText(profile?.email),
        score: Number.isInteger(entry.score) && entry.score >= 0 && entry.score <= 100 ? entry.score : null,
        correctAnswers: Number.isInteger(entry.score) && entry.score >= 0 && entry.score <= 100 && entry.score % 10 === 0
          ? entry.score / 10 : null,
        reward: asText(entry.rewardLabel),
        submittedAtMillis: Number.isSafeInteger(entry.submittedAtMillis) ? entry.submittedAtMillis : null,
        coupon: {
          issued,
          name: issued ? asText(coupon?.name) : null,
          status: issued ? status : "missing",
          expiresOn: issued ? asText(coupon?.expiresOn) : null,
          discountRate: issued && typeof coupon?.discountRate === "number" ? coupon.discountRate : null,
        },
      };
    }));
    const participants = items.filter((item): item is NonNullable<typeof item> => item !== null);
    participants.sort((a, b) => (b.submittedAtMillis ?? 0) - (a.submittedAtMillis ?? 0));
    return NextResponse.json({ participants, total: participants.length }, {
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch (error) {
    return couponApiFailure(error);
  }
}
