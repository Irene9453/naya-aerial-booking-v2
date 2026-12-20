"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";

type Reward = { id: string; userId: string; name: string; expiresOn: string;
  status: "available" | "redeemed" | "revoked" | "expired" | "unavailable"; fulfilledAtMillis: number | null };
const label: Record<Reward["status"], string> = { available:"可核銷", redeemed:"已核銷", revoked:"已失效", expired:"已過期", unavailable:"暫不可核銷" };

export default function WinterPrivateAdminPage() {
  const [member, setMember] = useState<User | null>(null);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<Record<string,string>>({});
  const [date, setDate] = useState<Record<string,string>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const fetchRewards = useCallback(async (user: User) => {
    const res = await fetch("/api/admin/winter-mission/private-rewards", {
      headers: { Authorization: "Bearer " + await user.getIdToken() }, cache: "no-store",
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "無法查詢一對一獎勵");
    setRewards(json.rewards ?? []);
  }, []);
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, user => {
      setMember(user); setLoading(Boolean(user)); setRewards([]); setError("");
      if (user) fetchRewards(user).catch(e => setError((e as Error).message)).finally(() => setLoading(false));
    });
    return () => unsubscribe();
  }, [fetchRewards]);
  async function fulfill(reward: Reward) {
    if (!member || busy || !window.confirm("確認這位會員已完成免費一對一課程？核銷後不可重複使用。")) return;
    const completed = date[reward.id] || "";
    const time = Date.parse(completed + "+08:00");
    if (!completed || !Number.isFinite(time) || time > Date.now()) {
      setError("請輸入已完成的上課日期與時間（台灣時間）。"); return;
    }
    setBusy(reward.id); setError(""); setMessage("");
    try {
      const res = await fetch("/api/admin/winter-mission/private-rewards", {
        method:"POST", headers:{ Authorization:"Bearer " + await member.getIdToken(), "Content-Type":"application/json" },
        body: JSON.stringify({rewardId: reward.id, fulfilledAtMillis:time, note:note[reward.id] || ""}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "核銷失敗");
      setMessage("已核銷一對一獎勵，並留存管理紀錄。");
      await fetchRewards(member);
    } catch(e) { setError((e as Error).message); } finally { setBusy(""); }
  }
  return <main className="mx-auto max-w-3xl space-y-5 px-4 py-10 text-slate-800">
    <Link href="/admin" className="text-sky-700 underline">← 返回管理後台</Link>
    <h1 className="text-2xl font-bold">冬日一對一獎勵核銷</h1>
    <p className="text-sm leading-6 text-slate-600">請先與會員確認一對一課程時間，確定課程已完成後才按下核銷。不會扣點或建立一般團體課預約。</p>
    {!member && <p>請先登入管理員帳號。</p>}
    {loading && <p>正在檢查權限與讀取獎勵…</p>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-emerald-800">{message}</p>}
    {!loading && !error && rewards.length === 0 && <p>目前沒有一對一獎勵。</p>}
    {rewards.map(reward => <section key={reward.id} className="space-y-3 rounded-2xl border bg-white p-5">
      <h2 className="font-bold text-lg">{reward.name}</h2>
      <p className="break-all text-xs text-slate-500">會員 UID：{reward.userId}</p>
      <p className="text-sm">狀態：{label[reward.status]}｜有效至 {reward.expiresOn} 23:59（台灣時間）</p>
      {reward.status === "available" && <>
        <label className="block text-sm">已完成課程時間（台灣時間）
          <input type="datetime-local" className="mt-1 block w-full rounded-xl border p-3"
            value={date[reward.id] ?? ""} onChange={e=>setDate(v=>({...v,[reward.id]:e.target.value}))} />
        </label>
        <label className="block text-sm">核銷紀錄（必要，至少兩字）
          <textarea className="mt-1 block w-full rounded-xl border p-3" rows={2}
            placeholder="例如：12/20 已完成一對一課程，教師確認"
            value={note[reward.id] ?? ""} onChange={e=>setNote(v=>({...v,[reward.id]:e.target.value}))} />
        </label>
        <button type="button" disabled={Boolean(busy) || !date[reward.id] || (note[reward.id] || "").trim().length < 2}
          onClick={()=>void fulfill(reward)} className="w-full rounded-xl bg-rose-700 p-3 font-semibold text-white disabled:opacity-50">
          {busy===reward.id ? "核銷中…" : "確認課程已完成並核銷"}
        </button>
      </>}
    </section>)}
  </main>;
}
