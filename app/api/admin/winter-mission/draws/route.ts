import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebaseAdmin";
import { couponApiUser, couponApiFailure, CouponApiError, safeCouponId } from "@/lib/couponApiAuth";
import { DRAW_PRIZES } from "@/lib/winterMission";

export const runtime = "nodejs";
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const statuses = new Set(["available", "reserved", "used", "expired", "revoked", "redeemed"]);

export async function GET(request: NextRequest) {
  try {
    const uid = await couponApiUser(request, true);
    const admin = await adminDb.collection("users").doc(uid).get();
    if (admin.data()?.role !== "admin") throw new CouponApiError("沒有管理員權限。", 403);

    const snapshot = await adminDb.collection("winterMissionDraws").get();
    const draws = await Promise.all(snapshot.docs.map(async doc => {
      const entry = doc.data();
      const orderId = text(entry.orderId);
      const userId = text(entry.userId);
      if (!safeCouponId(orderId) || !safeCouponId(userId) || doc.id !== orderId) return null;
      const prize = DRAW_PRIZES.find(p => p.key === entry.prizeKey);
      const [member, order, coupon, courseReward] = await Promise.all([
        adminDb.collection("users").doc(userId).get(),
        adminDb.collection("purchaseRequests").doc(orderId).get(),
        adminDb.collection("userCoupons").doc("winter_draw_" + orderId).get(),
        adminDb.collection("winterMissionCourseRewards").doc("winter_draw_" + orderId).get(),
      ]);
      const user = member.data();
      const purchase = order.data();
      const orderValid = purchase?.userId === userId && purchase?.status === "completed" &&
        purchase?.paymentStatus === "confirmed";
      const award = prize?.kind === "coupon" ? coupon.data() : courseReward.data();
      const awardValid = Boolean(prize && award?.userId === userId &&
        (prize.kind === "coupon"
          ? coupon.exists && award?.source === "winter_mission_draw"
          : courseReward.exists && award?.orderId === orderId && award?.prizeKey === prize.key));
      let awardStatus = awardValid && statuses.has(award?.status) ? String(award?.status) : "missing";
      if (awardStatus === "available" && Number.isSafeInteger(award?.expiresAtMillis) &&
          Number(award?.expiresAtMillis) <= Date.now()) awardStatus = "expired";
      return {
        orderId,
        userId,
        studentName: text(user?.name) || text(user?.displayName) || text(user?.nickname) || "未設定姓名",
        email: text(user?.email),
        packageName: text(purchase?.packageName) || "課卡",
        paymentReceivedAtMillis: Number.isSafeInteger(purchase?.paymentReceivedAtMillis)
          ? Number(purchase?.paymentReceivedAtMillis) : null,
        drawnAtMillis: entry.createdAt?.toMillis?.() ??
          (Number.isSafeInteger(entry.drawnAtMillis) ? entry.drawnAtMillis : null),
        prizeName: text(entry.prizeName) || prize?.name || "未知獎項",
        prizeKey: text(entry.prizeKey),
        awardStatus,
        expiresOn: awardValid ? text(award?.expiresOn) : text(entry.expiresOn),
        orderValid,
        awardValid,
      };
    }));
    const records = draws.filter((item): item is NonNullable<typeof item> => item !== null);
    records.sort((a,b) => (b.drawnAtMillis ?? 0) - (a.drawnAtMillis ?? 0));
    return NextResponse.json({ total: records.length, records }, {
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch(error) {
    return couponApiFailure(error);
  }
}
