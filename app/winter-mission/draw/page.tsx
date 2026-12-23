"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";

type DrawOrder = { id: string; packageName: string; claimed: boolean; prize: string | null };
type DrawData = { orders: DrawOrder[]; drawOpen: boolean };

export default function WinterPurchaseDrawPage() {
  const [requestedOrder, setRequestedOrder] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [data, setData] = useState<DrawData | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [result, setResult] = useState<{ prize: string; expiresOn: string } | null>(null);

  const load = useCallback(async () => {
    if (!auth.currentUser) return;
    const token = await auth.currentUser.getIdToken();
    const res = await fetch("/api/winter-mission/draw", {
      headers: { Authorization: "Bearer " + token }, cache: "no-store",
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "購課抽獎資料讀取失敗。");
    setData(json);
  }, []);

  useEffect(() => {
    setRequestedOrder(new URLSearchParams(window.location.search).get("orderId"));
    return onAuthStateChanged(auth, user => {
      setChecking(false);
      setSignedIn(Boolean(user));
      setError("");
      if (user) load().catch(e => setError(e instanceof Error ? e.message : "讀取失敗。"));
      else setData(null);
    });
  }, [load]);

  async function draw(orderId: string) {
    if (busyId || !window.confirm("每筆已確認收款的購課訂單限抽一次，確定開始抽獎？")) return;
    setBusyId(orderId); setError(""); setResult(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error("請先登入會員。");
      const res = await fetch("/api/winter-mission/draw", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "抽獎失敗。");
      setResult({ prize: json.prize, expiresOn: json.expiresOn });
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "抽獎失敗，請稍後重試。"); }
    finally { setBusyId(""); }
  }

  const orders = data?.orders ?? [];
  const ordered = requestedOrder
    ? [...orders].sort((a,b) => Number(b.id === requestedOrder) - Number(a.id === requestedOrder))
    : orders;

  return <main className="min-h-screen bg-gradient-to-b from-amber-50 via-white to-rose-50 px-4 py-10 text-slate-800">
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href="/buy-packages" className="text-sm font-semibold text-rose-700 underline">← 返回購課紀錄</Link>
      <header className="rounded-3xl bg-white p-7 text-center shadow-sm">
        <p className="text-5xl">🎁✨</p>
        <h1 className="mt-3 text-2xl font-bold text-rose-900">冬日購課驚喜抽獎</h1>
        <p className="mt-3 text-sm leading-7 text-slate-600">購買課卡並由老師確認收款後，符合活動資格的每筆訂單可以抽一次，百分百有獎。</p>
        <p className="mt-1 text-xs text-slate-500">購課資格期間：2026/12/20–2027/1/5；抽獎至 2027/1/10（台灣時間）</p>
      </header>
      <section className="rounded-3xl border border-amber-100 bg-white p-5 shadow-sm">
        <h2 className="text-center text-lg font-bold text-rose-900">🎀 每抽必中・冬日驚喜獎項</h2>
        <p className="mt-1 text-center text-xs text-slate-500">獎項機率固定，抽獎時由伺服器決定；每一筆成功付款訂單限抽一次。</p>
        <ul className="mt-4 space-y-2 text-sm text-slate-700">
          <li className="flex justify-between gap-3"><span>頭獎・免費空瑜一對一課程</span><strong>1%</strong></li>
          <li className="flex justify-between gap-3"><span>二獎・免費旋轉課程一堂</span><strong>4%</strong></li>
          <li className="flex justify-between gap-3"><span>三獎・免費空瑜課程一堂</span><strong>10%</strong></li>
          <li className="flex justify-between gap-3"><span>四獎・下次購課 8 折券</span><strong>25%</strong></li>
          <li className="flex justify-between gap-3"><span>幸運獎・下次購課 85 折券</span><strong>60%</strong></li>
        </ul>
        <p className="mt-3 text-xs leading-6 text-slate-500">每份獎勵自抽中日起有效六個月。優惠券限每筆課卡訂單使用一張，不得併用；免費一對一課程須聯絡老師安排。</p>
      </section>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
      {checking && <p className="rounded-xl bg-white p-5">正在確認會員登入狀態…</p>}
      {!checking && !signedIn && <section className="space-y-3 rounded-2xl bg-white p-6">
        <h2 className="font-bold">請從已登入的會員網站進入</h2>
        <p className="text-sm leading-7 text-slate-600">抽獎與你的真實購課訂單綁定，不能透過未登入的預覽版獲得抽獎機會。</p>
        <Link href="/member" className="block rounded-xl bg-rose-700 p-3 text-center font-semibold text-white">返回會員中心</Link>
      </section>}
      {signedIn && (
        <Link href="/winter-mission/rewards" className="block rounded-xl bg-white p-4 font-semibold text-rose-800 underline">
          🎁 查看及兌換我的冬日免費課獎勵
        </Link>
      )}
      {signedIn && !data && !error && <p className="rounded-xl bg-white p-5">正在核對已確認收款的購課訂單…</p>}
      {signedIn && data && <section className="space-y-4 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold">我的購課抽獎機會</h2>
        {orders.length === 0 && <p className="rounded-xl bg-slate-50 p-4 text-sm leading-7 text-slate-600">目前沒有符合活動條件且已確認收款的購課訂單。待老師確認購課後，抽獎機會才會在這裡出現。</p>}
        {ordered.map(order => <div key={order.id} className={`space-y-3 rounded-2xl border p-4 ${order.id === requestedOrder ? "border-amber-400 bg-amber-50/40" : "border-slate-200"}`}>
          <p className="font-semibold">{order.packageName}</p>
          {order.claimed ? <p className="text-sm text-emerald-700">🎉 已抽中：{order.prize}</p> :
            <button type="button" disabled={!data.drawOpen || Boolean(busyId)} onClick={() => draw(order.id)}
              className="w-full rounded-xl bg-amber-500 px-4 py-3 font-bold text-white disabled:opacity-40">
              {busyId === order.id ? "正在抽獎…" : data.drawOpen ? "🎲 立即抽獎（僅限一次）" : "抽獎期間尚未開始或已結束"}
            </button>}
        </div>)}
      </section>}
      {result && <section role="status" className="space-y-2 rounded-3xl bg-rose-100 p-6 text-center text-rose-900">
        <p className="text-3xl">🎉</p>
        <h2 className="text-xl font-bold">恭喜抽中：{result.prize}</h2>
        <p className="text-sm">獎勵有效至 {result.expiresOn} 23:59（台灣時間）</p>
        <Link href="/rewards" className="block text-sm font-bold underline">查看我的優惠券</Link>
        <Link href="/winter-mission/rewards" className="block text-sm font-bold underline">查看免費課程獎勵</Link>
      </section>}
      <p className="text-center text-xs text-slate-500">抽獎資格由系統依實際訂單付款及完成狀態驗證，不能自行新增機會。</p>
    </div>
  </main>;
}
