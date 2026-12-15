"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type PreviewCoupon = { score: number; reward: string; issuedAt: string; expiresOn: string };
const KEY = "naya_winter_mission_demo_tab_2026";

export default function WinterPreviewCoupons() {
  const [coupon, setCoupon] = useState<PreviewCoupon | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(KEY);
      if (stored) {
        const data = JSON.parse(stored) as PreviewCoupon;
        if (typeof data.score === "number" && typeof data.reward === "string" &&
            typeof data.issuedAt === "string" && typeof data.expiresOn === "string") setCoupon(data);
      }
    } catch { /* No cross-device or real membership storage in preview. */ }
    setLoaded(true);
  }, []);

  return <main className="min-h-screen bg-gradient-to-b from-rose-50 via-white to-amber-50 px-4 py-10 text-slate-800">
    <div className="mx-auto max-w-xl space-y-5">
      <Link href="/winter-mission-preview" className="text-sm font-semibold text-rose-700 underline">← 返回秘密任務</Link>
      <header className="rounded-3xl bg-white p-7 text-center shadow-sm">
        <p className="text-4xl">🦋🎟️</p>
        <h1 className="mt-3 text-2xl font-bold text-rose-900">我的冬日測試優惠券</h1>
        <p className="mt-2 text-sm text-slate-500">模擬會員中心「我的優惠券」領券結果</p>
      </header>
      {!loaded ? <p className="rounded-2xl bg-white p-5">正在讀取測試券…</p>
        : coupon ? <article className="space-y-3 rounded-3xl border border-rose-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold text-rose-700">✅ 測試券已產生 · 正式活動每個會員帳號限一次</p>
          <h2 className="text-2xl font-bold text-rose-900">冬日秘密任務 {coupon.reward}</h2>
          <p>闖關成績：{coupon.score} 分</p>
          <p className="text-sm text-slate-600">有效期限：{coupon.expiresOn} 23:59（台灣時間）</p>
          <p className="text-sm text-slate-600">每筆課卡訂單限一張優惠券，不可與其他優惠併用。</p>
          <p className="rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-900">測試券僅暫存於此分頁，不是 Firebase 真實會員優惠券，不代表帳號的正式領取資格，也不能折抵實際購課金額。</p>
        </article>
        : <div className="space-y-3 rounded-3xl bg-white p-6">
            <p>目前沒有測試優惠券，請先完成冬日秘密任務試玩。</p>
            <Link href="/winter-mission-preview" className="block rounded-xl bg-rose-700 p-3 text-center font-bold text-white">前往闖關</Link>
          </div>}
    </div>
  </main>;
}
