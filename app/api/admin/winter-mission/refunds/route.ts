import { FieldValue } from "firebase-admin/firestore";
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebaseAdmin";
import { couponApiUser, couponApiFailure, CouponApiError, safeCouponId } from "@/lib/couponApiAuth";
import { requireWinterRewardEmulator } from "@/lib/winterRewardTestGuard";
import { DRAW_PRIZES, MISSION_START, MISSION_END } from "@/lib/winterMission";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    requireWinterRewardEmulator();
    const adminId = await couponApiUser(request, true);
    const input = await request.json().catch(() => null);
    const orderId = input?.orderId;
    const reason = typeof input?.reason === "string" ? input.reason.trim() : "";
    if (!safeCouponId(orderId) || !["inspect", "record"].includes(input?.action) ||
        (input.action === "record" && (input.refundAlreadyCompleted !== true || reason.length < 2 || reason.length > 500))) {
      throw new CouponApiError("請輸入正確訂單編號、確認已完成全額退款並填寫紀錄原因。");
    }
    const result = await adminDb.runTransaction(async tx => {
      const orderRef = adminDb.collection("purchaseRequests").doc(orderId);
      const drawRef = adminDb.collection("winterMissionDraws").doc(orderId);
      const auditRef = adminDb.collection("winterMissionRefunds").doc(orderId);
      const [admin, orderSnap, drawSnap, audit] = await Promise.all([
        tx.get(adminDb.collection("users").doc(adminId)), tx.get(orderRef), tx.get(drawRef), tx.get(auditRef),
      ]);
      if (admin.data()?.role !== "admin") throw new CouponApiError("沒有管理員權限。", 403);
      const order = orderSnap.data();
      if (!order || order.status !== "completed" || !["confirmed", "refunded"].includes(order.paymentStatus) ||
          !safeCouponId(order.userId) || !Number.isFinite(order.paymentReceivedAtMillis) ||
          order.paymentReceivedAtMillis < MISSION_START || order.paymentReceivedAtMillis >= MISSION_END ||
          !Number.isInteger(order.packagePoints) || order.packagePoints <= 0) {
        throw new CouponApiError("找不到已收款或已退款的冬日活動點數訂單。", 404);
      }
      const draw = drawSnap.data();
      const summary = {
        orderId,
        packageName: String(order.packageName ?? "課程點數"),
        paymentStatus: String(order.paymentStatus),
        prizeName: typeof draw?.prizeName === "string" ? draw.prizeName : null,
      };
      if (audit.exists) return { ...summary, resolution: audit.data()?.resolution, alreadyRecorded: true };
      if (input.action === "inspect") return { ...summary, resolution: null, alreadyRecorded: false };

      let resolution: "no_draw" | "revoked" | "manual_review" = "no_draw";
      let reviewReason: string | null = null;
      if (draw) {
        const prize = DRAW_PRIZES.find(item => item.key === draw.prizeKey);
        const isMatchingDraw = draw.orderId === orderId && draw.userId === order.userId;
        if (!prize || !isMatchingDraw) {
          resolution = "manual_review";
          reviewReason = "draw_data_mismatch";
        } else {
          const isCoupon = prize.kind === "coupon";
          const rewardId = `winter_draw_${orderId}`;
          const rewardRef = adminDb.collection(isCoupon ? "userCoupons" : "winterMissionCourseRewards").doc(rewardId);
          const reward = (await tx.get(rewardRef)).data();
          const matches = reward?.userId === order.userId && (isCoupon
            ? reward?.source === "winter_mission_draw" && reward?.couponId === "winter_draw_2026"
            : reward?.orderId === orderId && reward?.prizeKey === draw.prizeKey);
          const unused = isCoupon
            ? reward?.usedAt == null && reward?.purchaseRequestId == null
            : reward?.redeemedAt == null && reward?.bookingId == null;
          if (matches && unused && ["available", "expired", "revoked"].includes(reward?.status)) {
            resolution = "revoked";
            if (reward?.status !== "revoked") tx.update(rewardRef, {
              status: "revoked", revokedAt: FieldValue.serverTimestamp(), revokedBy: adminId,
              revocationReason: "winter_purchase_refunded",
            });
          } else {
            resolution = "manual_review";
            reviewReason = matches ? "reward_already_used_or_reserved" : "reward_data_mismatch";
            if (matches && isCoupon && reward?.status === "reserved") {
              tx.update(rewardRef, { winterRefundReviewRequired: true });
            }
          }
        }
        if (isMatchingDraw) tx.update(drawRef, {
          refundResolution: resolution, refundReviewReason: reviewReason, refundRecordedAt: FieldValue.serverTimestamp(),
        });
      }
      if (order.paymentStatus !== "refunded") tx.update(orderRef, {
        paymentStatus: "refunded", winterRefundRecordedAt: FieldValue.serverTimestamp(),
      });
      tx.create(auditRef, {
        orderId, userId: order.userId, recordedBy: adminId, reason, resolution, reviewReason,
        recordedAt: FieldValue.serverTimestamp(),
      });
      return { ...summary, paymentStatus: "refunded", resolution, alreadyRecorded: false };
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return couponApiFailure(error);
  }
}
