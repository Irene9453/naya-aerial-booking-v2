import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb, adminAuth } from "@/lib/firebaseAdmin";
import { couponApiUser, couponApiFailure, CouponApiError } from "@/lib/couponApiAuth";
import { QUESTIONS, publicQuestions, MISSION_START, MISSION_END, LETTER, rewardForScore, sixMonthExpiry } from "@/lib/winterMission";

export const runtime = "nodejs";
const response = (data: Record<string, unknown>) => NextResponse.json(data);
export async function GET(request: NextRequest) {
  try {
    const uid = await couponApiUser(request);
    const couponId = "winter_quiz_2026_" + uid;
    const [attempt, couponSnapshot] = await Promise.all([
      adminDb.collection("winterMissionAttempts").doc(uid).get(),
      adminDb.collection("userCoupons").doc(couponId).get(),
    ]);
    const result = attempt.data();
    const coupon = couponSnapshot.data();
    // A result alone is not proof a coupon exists; inspect the actual issued entitlement.
    const couponIssued = attempt.exists && couponSnapshot.exists &&
      coupon?.userId === uid && coupon?.source === "winter_mission_quiz" &&
      coupon?.discountType === "percentage";
    const now = Date.now();
    return response({ questions: now >= MISSION_START && now < MISSION_END ? publicQuestions : [],
      active: now >= MISSION_START && now < MISSION_END,
      completed: attempt.exists, score: result?.score ?? null, reward: result?.rewardLabel ?? null,
      coupon: attempt.exists ? {
        issued: couponIssued,
        id: couponIssued ? couponId : null,
        status: couponIssued ? String(coupon?.status ?? "unknown") : null,
        expiresOn: couponIssued ? String(coupon?.expiresOn ?? "") : null,
        expiresAtMillis: couponIssued ? Number(coupon?.expiresAtMillis ?? 0) : null,
      } : null,
      letter: attempt.exists ? LETTER : null });
  } catch (error) { return couponApiFailure(error); }
}
export async function POST(request: NextRequest) {
  try {
    const uid = await couponApiUser(request);
    const now = Date.now();
    if (now < MISSION_START || now >= MISSION_END) throw new CouponApiError("目前不在活動期間。", 403);
    if (!(await adminAuth.getUser(uid)).emailVerified) throw new CouponApiError("請先完成 Email 驗證。", 403);
    const body = await request.json().catch(() => null);
    const answers = body?.answers;
    if (!Array.isArray(answers) || answers.length !== QUESTIONS.length ||
        !answers.every((x: unknown) => Number.isInteger(x) && Number(x) >= 0 && Number(x) < 4))
      throw new CouponApiError("請完整回答十道題目。");
    const score = QUESTIONS.reduce((sum, q, index) => sum + (q.answer === answers[index] ? 10 : 0), 0);
    const reward = rewardForScore(score);
    const attemptRef = adminDb.collection("winterMissionAttempts").doc(uid);
    const couponRef = adminDb.collection("userCoupons").doc("winter_quiz_2026_" + uid);
    const userRef = adminDb.collection("users").doc(uid);
    const result = await adminDb.runTransaction(async tx => {
      const [attempt, user, existingCoupon] = await Promise.all([
        tx.get(attemptRef), tx.get(userRef), tx.get(couponRef),
      ]);
      if (!user.exists || user.data()?.role !== "student") throw new CouponApiError("找不到學生會員資料。", 403);
      if (attempt.exists) throw new CouponApiError("你已完成過闖關，每位會員只能作答一次。", 409);
      if (existingCoupon.exists) throw new CouponApiError("此帳號已存在冬日闖關優惠券，請聯絡老師確認。", 409);
      const validity = sixMonthExpiry(now);
      tx.create(attemptRef, { userId: uid, answers, score, rewardLabel: reward.label, submittedAtMillis: now,
        createdAt: FieldValue.serverTimestamp() });
      tx.create(couponRef, { userId: uid, couponId: "winter_quiz_2026", name: "冬日秘密任務 " + reward.label,
        type: "reward", discountType: "percentage", discountRate: reward.rate,
        minimumPackagePoints: 0, maximumPackagePoints: null, status: "available",
        rewardCost: 0, source: "winter_mission_quiz", ...validity,
        issuedAt: FieldValue.serverTimestamp(), usedAt: null, purchaseRequestId: null });
      tx.create(adminDb.collection("notifications").doc("winter_quiz_2026_" + uid), {
        userId: uid, type: "coupon_gift", title: "冬日任務完成！",
        body: "恭喜獲得 " + reward.label + " 購課優惠券，還有娜婭給你的秘密信件。",
        isRead: false, createdAt: FieldValue.serverTimestamp() });
      return { score, reward: reward.label, coupon: { issued: true, id: couponRef.id, status: "available", expiresOn: validity.expiresOn, expiresAtMillis: validity.expiresAtMillis }, letter: LETTER };
    });
    return response({ success: true, ...result });
  } catch(error) { return couponApiFailure(error); }
}
