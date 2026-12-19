"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";

type Question = { question: string; options: readonly string[] };
type Mission = { questions: Question[]; active: boolean; completed: boolean; score: number | null; reward: string | null; letter: string | null; coupon: { issued: boolean; id: string | null; status: string | null; expiresOn: string | null; expiresAtMillis: number | null } | null };
export default function WinterMissionPage() {
  const [token, setToken] = useState("");
  const [authChecking, setAuthChecking] = useState(true);
  const [mission, setMission] = useState<Mission | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [letterRead, setLetterRead] = useState(false);
  const api = useCallback(async (path: string, method = "GET", body?: object) => {
    const current = await auth.currentUser?.getIdToken();
    if (!current) throw new Error("請先登入會員。");
    const res = await fetch(path, { method, headers: { Authorization: "Bearer " + current,
      ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const value = await res.json();
    if (!res.ok) throw new Error(value.error || "系統暫時無法處理。");
    return value;
  }, []);
  const refresh = useCallback(async () => {
    const missionData = await api("/api/winter-mission");
    setMission(missionData);
  }, [api]);
  useEffect(() => { const unsubscribe = onAuthStateChanged(auth, user => { setAuthChecking(false);
    if (!user) { setToken(""); setMission(null); setError(""); return; }
    setToken(user.uid); setError(""); refresh().catch(e => setError(e.message));
  }); return () => unsubscribe(); }, [refresh]);
  async function submit() {
    if (Object.keys(answers).length !== 10 || busy || !window.confirm("每人只能提交一次，確認送出答案嗎？")) return;
    setBusy(true); setError("");
    try { await api("/api/winter-mission", "POST", { answers: Array.from({ length: 10 }, (_, i) => answers[i]) });
      await refresh(); setLetterRead(false);
    } catch(e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const q = mission?.questions[index];
  return <main className="min-h-screen bg-gradient-to-b from-rose-50 via-white to-amber-50 px-4 py-10 text-slate-800">
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href="/member" className="text-sm text-rose-700 underline">← 返回會員中心</Link>
      <header className="rounded-3xl bg-white p-7 text-center shadow-sm">
        <div className="text-4xl">🎄🦋</div>
        <h1 className="mt-3 text-3xl font-bold text-rose-800">Naya&apos;s Secret Mission</h1>
        <p className="mt-2 text-rose-700">娜婭的冬日秘密任務</p>
        <p className="mt-2 text-sm text-slate-600">2026/12/20–2027/1/5 闖關，每位會員限挑戰一次</p>
        <p className="mt-1 text-sm text-slate-600">每題 10 分・完成即可收到老師的秘密信件 💌</p>
      </header>
      <section className="rounded-3xl border border-rose-100 bg-white p-6 shadow-sm">
        <h2 className="text-center text-lg font-bold text-rose-900">🎟️ 闖關成績與優惠獎勵</h2>
        <p className="mt-2 text-center text-sm leading-6 text-slate-600">每題 10 分，答對越多題，獲得的購課折扣越多；完成任務就有獎勵。</p>
        <div className="mt-4 overflow-hidden rounded-2xl border border-rose-100">
          <table className="w-full text-left text-sm">
            <thead className="bg-rose-50 text-rose-900"><tr><th className="px-3 py-3">答對題數</th><th className="px-3 py-3">分數</th><th className="px-3 py-3">可得優惠</th></tr></thead>
            <tbody className="divide-y divide-rose-100 text-slate-700">
              <tr><td className="px-3 py-3">0–5 題</td><td className="px-3 py-3">0–50 分</td><td className="px-3 py-3">9 折</td></tr>
              <tr><td className="px-3 py-3">6–7 題</td><td className="px-3 py-3">60–70 分</td><td className="px-3 py-3">85 折</td></tr>
              <tr><td className="px-3 py-3">8 題</td><td className="px-3 py-3">80 分</td><td className="px-3 py-3">8 折</td></tr>
              <tr><td className="px-3 py-3">9 題</td><td className="px-3 py-3">90 分</td><td className="px-3 py-3">7 折</td></tr>
              <tr className="bg-amber-50 font-bold text-rose-900"><td className="px-3 py-3">10 題</td><td className="px-3 py-3">100 分</td><td className="px-3 py-3">65 折</td></tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs leading-6 text-slate-500">每個會員帳號限闖關、領券一次；優惠券自動加入會員帳號「我的優惠券」，自發放日起有效六個月。每筆課卡訂單限使用一張，不得與其他優惠併用。</p>
      </section>
      {error && <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</div>}
      {authChecking ? <div className="rounded-xl bg-white p-5">正在確認會員登入狀態…</div> : !token ? <section className="space-y-4 rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-rose-800">🔒 僅限已登入會員參加</h2>
          <p className="text-sm leading-7 text-slate-600">冬日任務使用 Naya Aerial Booking 原本的會員登入狀態，不會另外要求帳號密碼。請先在同一網站登入會員，並從「會員中心 → 娜婭的冬日秘密任務」進入。</p>
          <p className="rounded-xl bg-amber-50 p-3 text-sm leading-6 text-amber-900">目前是獨立的預覽網域，無法直接沿用正式網站已登入的工作階段。正式整合後，將直接使用會員中心的登入狀態。</p>
          <Link href="/member" className="block rounded-xl bg-rose-700 p-3 text-center font-semibold text-white">返回會員中心</Link>
        </section>
        : !mission ? <div className="rounded-xl bg-white p-5">{error ? "會員已登入，但活動資料無法載入。請查看上方錯誤訊息。" : "正在讀取活動資料…"}</div>
        : mission.completed ? <section className="space-y-4 rounded-3xl bg-white p-6 shadow-sm">
            <div className="text-center text-4xl">🎉</div>
            <h2 className="text-center text-2xl font-bold">任務完成！{mission.score} 分</h2>
            <div className="space-y-4 rounded-2xl bg-amber-50/70 p-5">
              <div className="text-center">
                <p className="text-3xl">💌</p>
                <h3 className="mt-2 text-lg font-bold text-rose-900">娜婭有一封秘密信件要送給你</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">在揭曉專屬優惠之前，先看看老師想對你說的話。</p>
              </div>
              <article className="whitespace-pre-line rounded-xl bg-white/85 p-5 leading-8 text-slate-700">{mission.letter}</article>
              {!letterRead && <button type="button" className="w-full rounded-xl bg-rose-700 p-3 font-semibold text-white"
                onClick={() => setLetterRead(true)}>💝 我讀完了，查看我的冬日禮物</button>}
            </div>
            {letterRead && (mission.coupon?.issued ? <div className="space-y-3 rounded-2xl bg-rose-50 p-5 text-center">
              <p className="text-sm text-rose-700">🎟️ 你的冬日任務獎勵</p>
              <p className="text-3xl font-bold text-rose-900">{mission.reward}</p>
              <p className="font-semibold text-rose-900">{mission.coupon.status === "available" && (!mission.coupon.expiresAtMillis || Date.now() < mission.coupon.expiresAtMillis) ? "優惠券已發放至會員帳號" : "優惠券已發放（請查看目前使用狀態）"}</p>
              {mission.coupon.expiresOn && <p className="text-sm text-rose-800">有效期限：{mission.coupon.expiresOn} 23:59（台灣時間）</p>}
              <p className="text-xs text-slate-600">每筆課卡訂單限使用一張優惠券，不能與生日、新生或其他折扣券併用。</p>
              <Link href="/rewards#my-coupons" className="block rounded-xl bg-rose-700 p-3 font-semibold text-white">查看會員帳號「我的優惠券」 →</Link>
              <Link href="/buy-packages" className="block rounded-xl border border-rose-200 p-3 text-center text-sm font-semibold text-rose-800">前往購課使用優惠券</Link>
            </div> : <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">已儲存闖關成績，但目前無法確認優惠券發放紀錄，請聯絡老師協助核對，避免重複闖關。</p>)}
          </section>
        : mission.active && q ? <section className="space-y-5 rounded-3xl bg-white p-6 shadow-sm">
            <div className="flex justify-between text-sm text-slate-500"><span>第 {index + 1} / 10 題</span><span>已回答 {Object.keys(answers).length} 題</span></div>
            <div className="h-2 rounded-full bg-rose-100"><div className="h-2 rounded-full bg-rose-500" style={{ width: ((index + 1) * 10) + "%" }}/></div>
            <h2 className="text-xl font-bold">{index + 1}. {q.question}</h2>
            <div className="space-y-2">{q.options.map((option, i) =>
              <button key={i} onClick={() => setAnswers(previous => ({...previous, [index]: i}))}
                className={"w-full rounded-xl border p-4 text-left " + (answers[index] === i ? "border-rose-600 bg-rose-50" : "border-slate-200 hover:bg-slate-50")}>
                {"ABCD"[i]}. {option}</button>)}</div>
            <div className="flex gap-3">
              <button disabled={index === 0} onClick={() => setIndex(i => i - 1)} className="rounded-xl border px-5 py-3 disabled:opacity-40">上一題</button>
              {index < 9 ? <button disabled={answers[index] === undefined} onClick={() => setIndex(i => i + 1)} className="ml-auto rounded-xl bg-rose-700 px-5 py-3 text-white disabled:opacity-40">下一題</button>
              : <button disabled={busy || Object.keys(answers).length !== 10} onClick={submit} className="ml-auto rounded-xl bg-rose-700 px-5 py-3 text-white disabled:opacity-40">{busy ? "送出中…" : "確認送出（不可重考）"}</button>}
            </div>
          </section> : <p className="rounded-xl bg-white p-6 text-center">闖關尚未開放或已結束。</p>}
      <p className="text-center text-xs text-slate-500">Float with Strength. Find Yourself Within.</p>
    </div>
  </main>;
}
