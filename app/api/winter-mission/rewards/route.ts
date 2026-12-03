import { NextRequest, NextResponse } from "next/server";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/lib/firebaseAdmin";
import { couponApiUser, couponApiFailure, CouponApiError, safeCouponId } from "@/lib/couponApiAuth";
import { requireWinterRewardEmulator } from "@/lib/winterRewardTestGuard";

export const runtime = "nodejs";
type Prize = "aerial" | "spin" | "private";
const names: Record<Prize, string> = {
  aerial: "免費空瑜課程一堂", spin: "免費旋轉課程一堂", private: "免費空瑜一對一課程",
};
function prizeKey(v: unknown): v is Prize {
  return v === "aerial" || v === "spin" || v === "private";
}
function eligibleClass(data: FirebaseFirestore.DocumentData, key: Prize, now: number, expiry: number) {
  const start = data.startTime instanceof Timestamp ? data.startTime.toMillis() : NaN;
  const count = data.bookedCount ?? 0;
  if (key === "private" || data.status !== "open" || data.category === "special" ||
      !Number.isSafeInteger(data.capacity) || !Number.isSafeInteger(count) ||
      count < 0 || count >= data.capacity || !(start > now && start < expiry)) return false;
  const name = String(data.courseName ?? "").replace(/\s/g, "");
  if (/舞綢|空環|一對一|1對1|1:1|私人|包班/.test(name)) return false;
  const spin = /旋轉/.test(name) && !/靜態|非旋轉/.test(name);
  return key === "spin" ? spin : !/旋轉/.test(name) && /空瑜|空中瑜[伽珈]|低空瑜[伽珈]/.test(name);
}
function paidOrder(order: FirebaseFirestore.DocumentData | undefined, uid: string) {
  return order?.userId === uid && order.status === "completed" && order.paymentStatus === "confirmed";
}
function rewardMatchesOrder(rewardId: string, data: FirebaseFirestore.DocumentData) {
  return safeCouponId(data.orderId) && rewardId === `winter_draw_${data.orderId}`;
}

export async function GET(request: NextRequest) {
  try {
    requireWinterRewardEmulator();
    const uid = await couponApiUser(request);
    const now = Date.now();
    const [rewards, classes] = await Promise.all([
      adminDb.collection("winterMissionCourseRewards").where("userId", "==", uid).get(),
      adminDb.collection("classes").where("startTime", ">", Timestamp.fromMillis(now)).limit(500).get(),
    ]);
    const results = await Promise.all(rewards.docs.map(async doc => {
      const data = doc.data();
      const key = data.prizeKey;
      if (!prizeKey(key) || !rewardMatchesOrder(doc.id, data) ||
          !Number.isSafeInteger(data.expiresAtMillis)) return null;
      const base = { id: doc.id, prizeKey: key, name: names[key], expiresOn: data.expiresOn ?? null };
      const order = await adminDb.collection("purchaseRequests").doc(data.orderId).get();
      const status = data.status === "redeemed" ? "redeemed" :
        data.status === "revoked" || !paidOrder(order.data(), uid) ? "revoked" :
        data.expiresAtMillis <= now ? "expired" : data.status === "available" && data.bookingId == null ? "available" : "unavailable";
      return { ...base, status, classes: status === "available" ? classes.docs.flatMap(cls => {
        const c = cls.data();
        return eligibleClass(c, key, now, data.expiresAtMillis) ? [{
          id: cls.id, name: String(c.courseName), start: (c.startTime as Timestamp).toMillis(),
        }] : [];
      }) : [] };
    }));
    return NextResponse.json({ rewards: results.filter(Boolean) });
  } catch (error) {
    return couponApiFailure(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    requireWinterRewardEmulator();
    const uid = await couponApiUser(request);
    const authUser = await adminAuth.getUser(uid);
    if (!authUser.emailVerified) throw new CouponApiError("請先完成 Email 驗證。", 403);
    const input = await request.json().catch(() => null);
    const rewardId = input?.rewardId;
    const classId = input?.classId;
    if (!safeCouponId(rewardId) || !safeCouponId(classId)) throw new CouponApiError("獎勵或課程資料不正確。");
    const rewardRef = adminDb.collection("winterMissionCourseRewards").doc(rewardId);
    const userRef = adminDb.collection("users").doc(uid);
    const classRef = adminDb.collection("classes").doc(classId);
    const bookingId = `${uid}_${classId}`;
    const bookingRef = adminDb.collection("bookings").doc(bookingId);
    const waitlistRef = adminDb.collection("waitlists").doc(bookingId);
    const notificationRef = adminDb.collection("notifications").doc();

    await adminDb.runTransaction(async tx => {
      const [reward, user, cls, booking, waitlist] = await Promise.all([
        tx.get(rewardRef), tx.get(userRef), tx.get(classRef), tx.get(bookingRef), tx.get(waitlistRef),
      ]);
      const data = reward.data();
      const c = cls.data();
      if (!data || data.userId !== uid || user.data()?.role !== "student" || !rewardMatchesOrder(rewardId, data))
        throw new CouponApiError("找不到可用的課程獎勵。", 404);
      if (data.status !== "available" || data.bookingId != null) throw new CouponApiError("此獎勵已使用或無法使用。", 409);
      const order = await tx.get(adminDb.collection("purchaseRequests").doc(data.orderId));
      if (!paidOrder(order.data(), uid)) throw new CouponApiError("原購課訂單已不符合兌換資格。", 409);
      const now = Date.now();
      const expiry = data.expiresAtMillis;
      if (!Number.isSafeInteger(expiry) || expiry <= now) throw new CouponApiError("獎勵已過期。", 409);
      if (data.prizeKey === "private") throw new CouponApiError("一對一課程請聯絡老師安排，不開放自助預約。");
      if (!c || !prizeKey(data.prizeKey) || !eligibleClass(c, data.prizeKey, now, expiry))
        throw new CouponApiError("這堂課目前不可用此獎勵預約。", 409);
      if (booking.exists && !["cancelled", "admin_cancelled"].includes(booking.data()?.status))
        throw new CouponApiError("這堂課已有預約紀錄。", 409);

      tx.update(rewardRef, { status: "redeemed", bookingId, classId, redeemedAt: FieldValue.serverTimestamp() });
      tx.update(classRef, { bookedCount: (c.bookedCount ?? 0) + 1 });
      tx.set(bookingRef, {
        userId: uid, classId, courseName: c.courseName, classStartTime: c.startTime,
        paymentType: "winter_course_reward", winterRewardId: rewardId, pointsUsed: 0,
        status: "booked", createdAt: FieldValue.serverTimestamp(), cancelledAt: null, pointsRefunded: 0,
      });
      if (waitlist.data()?.status === "waiting")
        tx.update(waitlistRef, { status: "converted", convertedAt: FieldValue.serverTimestamp() });
      tx.create(notificationRef, {
        userId: uid, type: "booking", title: "冬日獎勵預約成功",
        body: `你已用冬日獎勵預約 ${c.courseName}，未扣點。`,
        classId, bookingId, courseName: c.courseName, classStartTime: c.startTime,
        isRead: false, createdAt: FieldValue.serverTimestamp(),
      });
    });
    return NextResponse.json({ success: true, bookingId });
  } catch (error) {
    return couponApiFailure(error);
  }
}
