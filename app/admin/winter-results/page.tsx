"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";

type Participant = {
  userId: string; studentName: string; email: string;
  score: number | null; correctAnswers: number | null; reward: string;
  submittedAtMillis: number | null;
  coupon: { issued: boolean; name: string | null; status: string;
    expiresOn: string | null; discountRate: number | null };
};

const statusLabels: Record<string, string> = {
  available: "可使用", reserved: "結帳保留中", used: "已使用",
  expired: "已過期", revoked: "已作廢", missing: "未查到發券紀錄",
  unknown: "狀態需核對",
};
const formattedDate = (millis: number | null) => millis === null ? "—" :
  new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei", dateStyle: "medium", timeStyle: "short",
  }).format(new Date(millis));

export default function WinterMissionAdminResults() {
  const [member, setMember] = useState<User | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState("");

  const load = useCallback(async (user: User) => {
    const response = await fetch("/api/admin/winter-mission/results", {
      cache: "no-store",
      headers: { Authorization: "Bearer " + await user.getIdToken() },
    });
    const value = await response.json();
    if (!response.ok) throw new Error(value.error || "無法讀取冬日闖關成績。");
    setParticipants(value.participants ?? []);
  }, []);

  useEffect(() => {
    let sequence = 0;
    const unsubscribe = onAuthStateChanged(auth, user => {
      const current = ++sequence;
      setMember(user); setParticipants([]); setError(""); setLoading(Boolean(user));
      if (!user) return;
      load(user).catch(e => {
        if (current === sequence) setError(e instanceof Error ? e.message : "讀取失敗。");
      }).finally(() => {
        if (current === sequence) setLoading(false);
      });
    });
    return () => { sequence++; unsubscribe(); };
  }, [load]);

  const results = useMemo(() => participants.filter(participant => {
    const q = query.trim().toLocaleLowerCase();
    const matched = !q || [participant.studentName, participant.email, participant.userId]
      .some(value => value.toLocaleLowerCase().includes(q));
    const category = filter === "all" || (filter === "missing"
      ? !participant.coupon.issued
      : String(participant.correctAnswers) === filter);
    return matched && category;
  }), [participants, query, filter]);

  const completed = participants.length;
  const average = completed ? (participants.reduce((sum, p) => sum + (p.score ?? 0), 0) / completed).toFixed(1) : "—";
  const missing = participants.filter(p => !p.coupon.issued).length;

  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-800 sm:px-6">
    <div className="mx-auto max-w-6xl space-y-5">
      <Link href="/admin" className="inline-block text-sm font-semibold text-rose-700 underline">← 返回管理後台</Link>
      <header className="rounded-3xl bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-rose-900">🦋 冬日闖關紀錄</h1>
        <p className="mt-2 text-sm text-slate-600">查看參加的會員、答對題數、成績及實際發放的優惠券。資料直接來自正式闖關紀錄與會員優惠券。</p>
      </header>
      {!member && !loading && <p className="rounded-xl bg-white p-5">請先以管理員帳號登入。</p>}
      {loading && <p role="status" className="rounded-xl bg-white p-5">正在載入闖關紀錄…</p>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
      {member && !loading && !error && <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-white p-5 shadow-sm"><p className="text-sm text-slate-500">已闖關人數</p><p className="mt-1 text-3xl font-bold">{completed}</p></div>
          <div className="rounded-2xl bg-white p-5 shadow-sm"><p className="text-sm text-slate-500">平均分數</p><p className="mt-1 text-3xl font-bold">{average}</p></div>
          <div className="col-span-2 rounded-2xl bg-white p-5 shadow-sm sm:col-span-1"><p className="text-sm text-slate-500">發券異常待核對</p><p className={"mt-1 text-3xl font-bold " + (missing ? "text-red-700" : "text-slate-800")}>{missing}</p></div>
        </div>
        <div className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm sm:flex-row">
          <label className="flex-1 text-sm font-medium">搜尋會員
            <input type="search" placeholder="學生姓名、Email 或會員 UID" value={query} onChange={e => setQuery(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal" />
          </label>
          <label className="text-sm font-medium">篩選成績
            <select value={filter} onChange={e => setFilter(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal sm:w-48">
              <option value="all">全部成績</option>
              {Array.from({ length: 11 }, (_, n) => <option key={n} value={String(n)}>答對 {n} 題</option>)}
              <option value="missing">未查到發券</option>
            </select>
          </label>
          <button type="button" onClick={() => {
            if (!member) return;
            setLoading(true); setError("");
            load(member).catch(e => setError(e instanceof Error ? e.message : "讀取失敗。"))
              .finally(() => setLoading(false));
          }} className="self-end rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold">重新整理</button>
        </div>
        <p className="text-sm text-slate-500">顯示 {results.length} / {completed} 位已完成闖關的學生</p>
        <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
          <table className="w-full min-w-[790px] text-left text-sm">
            <thead className="bg-rose-50 text-rose-900">
              <tr>
                <th className="px-4 py-3">學生</th><th className="px-4 py-3">完成時間</th>
                <th className="px-4 py-3">答對／成績</th><th className="px-4 py-3">取得優惠</th>
                <th className="px-4 py-3">優惠券狀態</th><th className="px-4 py-3">到期日</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.map(p => <tr key={p.userId} className="align-top">
                <td className="px-4 py-3"><p className="font-semibold">{p.studentName}</p>
                  <p className="text-xs text-slate-500">{p.email || "未提供 Email"}</p></td>
                <td className="whitespace-nowrap px-4 py-3">{formattedDate(p.submittedAtMillis)}</td>
                <td className="whitespace-nowrap px-4 py-3"><span className="font-bold">{p.correctAnswers ?? "—"} / 10 題</span>
                  <span className="block text-slate-500">{p.score ?? "—"} 分</span></td>
                <td className="px-4 py-3 font-semibold text-rose-800">{p.coupon.issued ? p.coupon.name || p.reward : p.reward || "—"}</td>
                <td className="px-4 py-3">{statusLabels[p.coupon.status] ?? "狀態需核對"}</td>
                <td className="whitespace-nowrap px-4 py-3">{p.coupon.expiresOn ? p.coupon.expiresOn + " 23:59" : "—"}</td>
              </tr>)}
              {!results.length && <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500">沒有符合條件的闖關紀錄。</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="text-xs leading-6 text-slate-500">本頁僅供管理員查看。優惠券若已過期或核銷，狀態依會員優惠券資料顯示；不會更動學生的分數、點數或優惠券。</p>
      </>}
    </div>
  </main>;
}
