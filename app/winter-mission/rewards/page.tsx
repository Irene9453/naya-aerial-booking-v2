"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";

type ClassOption = { id: string; name: string; start: number };
type Reward = { id: string; name: string; prizeKey: "aerial" | "spin" | "private"; expiresOn: string | null;
  status: "available" | "redeemed" | "revoked" | "expired" | "unavailable"; classes: ClassOption[] };
const labels: Record<Reward["status"], string> = {
  available: "可使用", redeemed: "已兌換", revoked: "已失效", expired: "已過期", unavailable: "暫不可使用",
};
const enabled = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR === "true" &&
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID === "demo-naya-aerial";
const taipeiTime = new Intl.DateTimeFormat("zh-TW", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Taipei" });

export default function WinterRewardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function read(member: User, signal?: AbortSignal) {
    const token = await member.getIdToken();
    const res = await fetch("/api/winter-mission/rewards", {
      headers: { Authorization: "Bearer " + token }, cache: "no-store", signal,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "無法讀取獎勵。");
    return data.rewards as Reward[];
  }

  useEffect(() => {
    if (!enabled) return;
    let pending: AbortController | undefined;
    const unsubscribe = onAuthStateChanged(auth, member => {
      pending?.abort();
      setUser(member); setRewards([]); setError(""); setMessage(""); setLoading(Boolean(member));
      if (!member) return;
      const active = new AbortController();
      pending = active;
      read(member, active.signal).then(list => {
        if (!active.signal.aborted) setRewards(list);
      }).catch((e: unknown) => {
        if (!active.signal.aborted) setError(e instanceof Error ? e.message : "讀取失敗。");
      }).finally(() => { if (!active.signal.aborted) setLoading(false); });
    });
    return () => { pending?.abort(); unsubscribe(); };
  }, []);

  async function redeem(reward: Reward, cls: ClassOption) {
    if (!user || busy || !window.confirm(`確定用「${reward.name}」預約 ${cls.name}？這次預約不扣點。`)) return;
    setBusy(reward.id); setError(""); setMessage("");
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/winter-mission/rewards", {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ rewardId: reward.id, classId: cls.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "預約失敗。");
      if (auth.currentUser?.uid !== user.uid) return;
      setRewards(list => list.map(r => r.id === reward.id ? { ...r, status: "redeemed", classes: [] } : r));
      setMessage(`已用冬日獎勵預約 ${cls.name}，未扣點。`);
    } catch (e) {
      if (auth.currentUser?.uid === user.uid) setError(e instanceof Error ? e.message : "預約失敗。");
    } finally { setBusy(""); }
  }

  return <main className="mx-auto max-w-2xl space-y-4 px-4 py-10 text-slate-800">
    <Link href="/winter-mission/draw" className="text-sm text-rose-700 underline">← 返回購課抽獎</Link>
    <h1 className="text-2xl font-bold">冬日免費課獎勵</h1>
    {!enabled ? <p>課程兌換目前只在隔離測試環境開放。</p> :
      loading ? <p role="status">正在讀取會員獎勵…</p> :
      !user ? <p>請先登入會員，再查看獎勵。</p> :
      !rewards.length && !error ? <p>目前沒有免費課程獎勵。</p> : null}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-emerald-800">{message}</p>}
    {rewards.map(reward => <section key={reward.id} className="space-y-3 rounded-2xl border p-4">
      <h2 className="font-semibold">{reward.name}</h2>
      <p className="text-sm">{labels[reward.status]}{reward.expiresOn && `｜有效至 ${reward.expiresOn}（台灣時間）`}</p>
      {reward.status === "available" && (reward.prizeKey === "private" ?
        <p className="text-sm">一對一課程請聯絡老師安排時段，不會在此自動預約。</p> :
        reward.classes.length ? <ul className="space-y-2">
          {reward.classes.map(cls => <li key={cls.id}>
            <button type="button" disabled={Boolean(busy)} onClick={() => void redeem(reward, cls)}
              className="w-full rounded-xl bg-rose-700 p-3 text-left text-white disabled:opacity-50">
              {cls.name}｜{taipeiTime.format(cls.start)}｜{busy === reward.id ? "處理中…" : "使用獎勵預約"}
            </button>
          </li>)}
        </ul> : <p className="text-sm">目前沒有符合此獎勵並可預約的課程。</p>)}
    </section>)}
  </main>;
}
