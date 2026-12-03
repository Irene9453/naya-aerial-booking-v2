"use client";

import Link from "next/link";
import { useState } from "react";

const PRIZES = [
  { name: "免費空瑜一對一課程", weight: 1 },
  { name: "免費旋轉課程 1 堂", weight: 4 },
  { name: "免費空瑜課程一堂", weight: 10 },
  { name: "下次購課 8 折券", weight: 25 },
  { name: "下次購課 85 折券", weight: 60 },
] as const;

type PurchaseStage = "new" | "pending" | "confirmed" | "drawn";
export default function PurchaseLotteryPreviewPage() {
  const [stage, setStage] = useState<PurchaseStage>("new");
  const [prize, setPrize] = useState("");
  const [count, setCount] = useState(1);
  function simulateDraw() {
    if (stage !== "confirmed") return;
    const roll = Math.floor(Math.random() * 100);
    let cumulative = 0;
    const found = PRIZES.find(item => (cumulative += item.weight) > roll);
    setPrize(found?.name ?? PRIZES[4].name);
    setStage("drawn");
  }
  const reset = () => { setStage("new"); setPrize(""); setCount(n=>n+1); };
  return <main className="min-h-screen bg-gradient-to-b from-amber-50 via-white to-rose-50 px-4 py-10 text-slate-800">
    <div className="mx-auto max-w-xl space-y-6">
      <Link href="/winter-mission-preview" className="text-sm font-semibold text-rose-700 underline">← 返回冬日闖關試玩</Link>
      <div className="rounded-3xl bg-white p-7 text-center shadow-sm">
        <p className="text-5xl">🎁✨</p>
        <h1 className="mt-4 text-2xl font-bold text-rose-900">冬日購課驚喜抽獎</h1>
        <p className="mt-3 text-sm leading-7 text-slate-600">這是與闖關完全分開的購課流程。必須完成訂單並確認收款後，才能得到一筆抽獎機會。</p>
        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">純試玩：所有購買、付款確認和抽獎皆為畫面模擬，不涉及真實金流、會員點數或獎勵。</p>
      </div>
      <section className="space-y-4 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="font-bold">模擬購課訂單 #{count.toString().padStart(3,"0")}</h2>
        <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
          <div><p className="font-semibold">空中瑜伽課卡</p><p className="mt-1 text-sm text-slate-500">體驗用虛構商品，不會實際購買</p></div>
          <span className="text-sm font-semibold text-rose-800">示範訂單</span>
        </div>
        <div className="rounded-xl bg-slate-50 p-4 text-sm leading-7">
          <p>付款狀態：<strong>{stage==="new"?"尚未送出":stage==="pending"?"等待確認收款":"已確認收款"}</strong></p>
          <p>抽獎資格：<strong>{stage==="confirmed"?"已獲得 1 次":stage==="drawn"?"已使用（0 次剩餘）":"尚未取得"}</strong></p>
        </div>
        {stage === "new" && <button onClick={()=>setStage("pending")} className="w-full rounded-xl bg-sky-700 p-4 font-bold text-white">① 模擬送出購課申請</button>}
        {stage === "pending" && <>
          <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">申請送出不代表付款成功，現在還不能抽獎。</p>
          <button onClick={()=>setStage("confirmed")} className="w-full rounded-xl bg-emerald-700 p-4 font-bold text-white">② 模擬老師確認收款與完成購課</button>
        </>}
        {stage === "confirmed" && <>
          <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">✅ 已確認收款！此筆訂單獲得 1 次抽獎機會。</p>
          <button onClick={simulateDraw} className="w-full rounded-xl bg-amber-500 p-4 font-bold text-white">③ 🎲 使用這筆訂單的抽獎機會</button>
        </>}
        {stage === "drawn" && <div className="space-y-3 rounded-2xl bg-rose-50 p-5 text-center">
          <p className="text-4xl">🎉</p>
          <p className="font-bold text-rose-900">恭喜抽中：{prize}</p>
          <p className="text-sm text-slate-600">本筆訂單已抽獎，不可重抽。正式版獎品有效期限為領取後六個月。</p>
        </div>}
        {stage === "drawn" && <button onClick={reset} className="w-full rounded-xl border border-rose-200 p-3 font-semibold text-rose-800">模擬另一筆購課（重新體驗）</button>}
      </section>
      <p className="text-center text-xs leading-6 text-slate-500">正式流程：每筆符合活動日期的課卡購買訂單，僅在系統確認付款及購買完成後，才可抽一次。抽獎由伺服器核對訂單狀態。</p>
    </div>
  </main>;
}
