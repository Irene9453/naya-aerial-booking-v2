import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebaseAdmin";
import { couponApiUser, couponApiFailure, CouponApiError, safeCouponId } from "@/lib/couponApiAuth";
import { requireWinterRewardEmulator } from "@/lib/winterRewardTestGuard";

export const runtime = "nodejs";

/** Admin-operated private lesson completion: no fake class bookings or point transfers. */
export async function GET(request: NextRequest) {
  try {
    requireWinterRewardEmulator();
    const adminId = await couponApiUser(request, true);
    const profile = await adminDb.collection("users").doc(adminId).get();
    if (profile.data()?.role !== "admin") throw new CouponApiError("沒有管理員權限。", 403);
    const rewards = await adminDb.collection("winterMissionCourseRewards").where("prizeKey", "==", "private").get();
    const results = await Promise.all(rewards.docs.map(async snap => {
      const data = snap.data();
      if (snap.id !== "winter_draw_" + data.orderId || !safeCouponId(data.orderId) || !safeCouponId(data.userId)) return null;
      const order = await adminDb.collection("purchaseRequests").doc(data.orderId).get();
      const validOrder = order.data()?.userId === data.userId && order.data()?.status === "completed" && order.data()?.paymentStatus === "confirmed";
      const status = data.status === "redeemed" ? "redeemed" : data.status === "revoked" || !validOrder ? "revoked" :
        data.expiresAtMillis <= Date.now() ? "expired" : data.status === "available" ? "available" : "unavailable";
      return { id: snap.id, userId: data.userId, name: String(data.name ?? "免費空瑜一對一課程"),
        expiresOn: String(data.expiresOn ?? ""), status, fulfilledAtMillis: data.fulfilledAtMillis ?? null };
    }));
    return NextResponse.json({ rewards: results.filter(Boolean) });
  } catch(error) { return couponApiFailure(error); }
}

export async function POST(request: NextRequest) {
  try {
    requireWinterRewardEmulator();
    const adminId = await couponApiUser(request, true);
    const body = await request.json().catch(() => null);
    const rewardId = body?.rewardId;
    const note = typeof body?.note === "string" ? body.note.trim() : "";
    const fulfilledAtMillis = body?.fulfilledAtMillis;
    if (!safeCouponId(rewardId) || !rewardId.startsWith("winter_draw_") || note.length < 2 || note.length > 500 ||
        !Number.isSafeInteger(fulfilledAtMillis) || fulfilledAtMillis > Date.now() || fulfilledAtMillis <= 0) {
      throw new CouponApiError("請填寫正確獎勵編號、已完成的一對一上課日期及核銷備註。");
    }
    const result = await adminDb.runTransaction(async tx => {
      const adminRef = adminDb.collection("users").doc(adminId);
      const rewardRef = adminDb.collection("winterMissionCourseRewards").doc(rewardId);
      const auditRef = adminDb.collection("winterMissionPrivateFulfillments").doc(rewardId);
      const [admin, reward, audit] = await Promise.all([tx.get(adminRef), tx.get(rewardRef), tx.get(auditRef)]);
      if (admin.data()?.role !== "admin") throw new CouponApiError("沒有管理員權限。", 403);
      const data = reward.data();
      if (!data || data.prizeKey !== "private" || data.status !== "available" ||
          !safeCouponId(data.orderId) || rewardId !== "winter_draw_" + data.orderId ||
          !safeCouponId(data.userId) || audit.exists) throw new CouponApiError("一對一獎勵已核銷或資料不符合資格。", 409);
      if (!Number.isSafeInteger(data.expiresAtMillis) || fulfilledAtMillis >= data.expiresAtMillis ||
          data.expiresAtMillis <= Date.now()) throw new CouponApiError("一對一獎勵已到期或上課日期不符。", 409);
      const order = await tx.get(adminDb.collection("purchaseRequests").doc(data.orderId));
      if (order.data()?.userId !== data.userId || order.data()?.status !== "completed" ||
          order.data()?.paymentStatus !== "confirmed") throw new CouponApiError("原購課訂單不符合使用資格。", 409);
      tx.update(rewardRef, { status: "redeemed", redeemedAt: FieldValue.serverTimestamp(),
        fulfilledAtMillis, fulfilledBy: adminId, fulfillmentNote: note });
      tx.create(auditRef, { rewardId, userId: data.userId, orderId: data.orderId,
        completedAtMillis: fulfilledAtMillis, note, adminId, recordedAt: FieldValue.serverTimestamp() });
      tx.create(adminDb.collection("notifications").doc("winter_private_fulfilled_" + rewardId), {
        userId: data.userId, type: "booking", title: "冬日一對一獎勵已完成",
        body: "免費空瑜一對一課程已由老師完成核銷，謝謝你與娜婭一起飛！",
        isRead: false, createdAt: FieldValue.serverTimestamp() });
      return { rewardId, status: "redeemed" };
    });
    return NextResponse.json({ success: true, ...result });
  } catch(error) { return couponApiFailure(error); }
}
