import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { randomInt } from "node:crypto";
import { adminDb, adminAuth } from "@/lib/firebaseAdmin";
import { couponApiUser, couponApiFailure, CouponApiError, safeCouponId } from "@/lib/couponApiAuth";
import { DRAW_PRIZES, MISSION_START, MISSION_END, DRAW_END, sixMonthExpiry } from "@/lib/winterMission";
export const runtime = "nodejs";

async function eligibleOrders(uid: string) {
  const snapshot = await adminDb.collection("purchaseRequests").where("userId", "==", uid).get();
  return snapshot.docs.filter(doc => {
    const order = doc.data();
    return order.status === "completed" && order.paymentStatus === "confirmed"
      && Number.isFinite(order.paymentReceivedAtMillis)
      && order.paymentReceivedAtMillis >= MISSION_START
      && order.paymentReceivedAtMillis < MISSION_END
      && Number(order.packagePoints) > 0;
  }).map(doc => ({ id: doc.id, packageName: String(doc.data().packageName ?? "課程點數") }));
}
export async function GET(request: NextRequest) {
  try {
    const uid = await couponApiUser(request);
    const orders = await eligibleOrders(uid);
    const draws = await Promise.all(orders.map(o => adminDb.collection("winterMissionDraws").doc(o.id).get()));
    return NextResponse.json({ drawOpen: Date.now() >= MISSION_START && Date.now() < DRAW_END,
      orders: orders.map((o, i) => ({ ...o, claimed: draws[i].exists, prize: draws[i].data()?.prizeName ?? null })) });
  } catch(error) { return couponApiFailure(error); }
}
export async function POST(request: NextRequest) {
  try {
    const uid = await couponApiUser(request);
    const now = Date.now();
    if (now < MISSION_START || now >= DRAW_END) throw new CouponApiError("目前不在抽獎期間。", 403);
    if (!(await adminAuth.getUser(uid)).emailVerified) throw new CouponApiError("請先完成 Email 驗證。", 403);
    const body = await request.json().catch(() => null);
    const orderId = body?.orderId;
    if (!safeCouponId(orderId)) throw new CouponApiError("訂單編號不正確。");
    const orderRef = adminDb.collection("purchaseRequests").doc(orderId);
    const drawRef = adminDb.collection("winterMissionDraws").doc(orderId);
    const roll = randomInt(100);
    let cumulative = 0;
    const prize = DRAW_PRIZES.find(p => (cumulative += p.weight) > roll)!;
    const result = await adminDb.runTransaction(async tx => {
      const [orderSnap, drawSnap, userSnap] = await Promise.all([
        tx.get(orderRef), tx.get(drawRef), tx.get(adminDb.collection("users").doc(uid))
      ]);
      if (!userSnap.exists || userSnap.data()?.role !== "student") throw new CouponApiError("找不到學生會員資料。", 403);
      const order = orderSnap.data();
      if (!order || order.userId !== uid || order.status !== "completed" || order.paymentStatus !== "confirmed" ||
          !Number.isFinite(order.paymentReceivedAtMillis) ||
          order.paymentReceivedAtMillis < MISSION_START || order.paymentReceivedAtMillis >= MISSION_END ||
          !Number.isInteger(order.packagePoints) || order.packagePoints <= 0)
        throw new CouponApiError("此訂單不符合活動抽獎資格。", 403);
      if (drawSnap.exists) throw new CouponApiError("此訂單已完成抽獎，不可重抽。", 409);
      const validity = sixMonthExpiry(now);
      const rewardId = "winter_draw_" + orderId;
      tx.create(drawRef, { userId: uid, orderId, prizeKey: prize.key, prizeName: prize.name, roll,
        ...validity, createdAt: FieldValue.serverTimestamp() });
      if (prize.kind === "coupon") {
        tx.create(adminDb.collection("userCoupons").doc(rewardId), {
          userId: uid, couponId: "winter_draw_2026", name: prize.name, type: "reward",
          discountType: "percentage", discountRate: prize.rate, minimumPackagePoints: 0, maximumPackagePoints: null,
          status: "available", source: "winter_mission_draw", rewardCost: 0,
          ...validity, issuedAt: FieldValue.serverTimestamp(), usedAt: null, purchaseRequestId: null
        });
      } else {
        // Separate, dedicated entitlement: NOT ordinary point balance or generic voucher.
        // Redemption requires a course-specific admin workflow before production activation.
        tx.create(adminDb.collection("winterMissionCourseRewards").doc(rewardId), {
          userId: uid, orderId, prizeKey: prize.key, name: prize.name, status: "available",
          ...validity, createdAt: FieldValue.serverTimestamp(), redeemedAt: null
        });
      }
      tx.create(adminDb.collection("notifications").doc(rewardId), {
        userId: uid, type: "coupon_gift", title: "冬日秘密任務中獎！", body: "恭喜獲得：" + prize.name,
        isRead: false, createdAt: FieldValue.serverTimestamp()
      });
      return { prize: prize.name, rewardId, expiresOn: validity.expiresOn };
    });
    return NextResponse.json({ success: true, ...result });
  } catch(error) { return couponApiFailure(error); }
}
