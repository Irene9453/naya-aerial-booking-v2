"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";

type RecordRow = {
  orderId: string; userId: string; studentName: string; email: string;
  packageName: string; paymentReceivedAtMillis: number | null;
  drawnAtMillis: number | null; prizeName: string; prizeKey: string;
  awardStatus: string; expiresOn: string; orderValid: boolean; awardValid: boolean;
};
const statuses: Record<string,string> = {
  available: "可使用", used: "已使用", redeemed: "已兌換",
  reserved: "結帳保留中", expired: "已過期", revoked: "已撤銷", missing: "未找到獎勵",
};
const formatTime = (value: number | null) => value === null ? "—" :
  new Intl.DateTimeFormat("zh-TW", { timeZone:"Asia/Taipei", dateStyle:"medium", timeStyle:"short" })
    .format(new Date(value));

export default function WinterDrawAdminPage() {
  const [user, setUser] = useState<User|null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [records,setRecords] = useState<RecordRow[]>([]);
  const [search,setSearch] = useState("");
  const [filter,setFilter] = useState("all");

  const reload = useCallback(async (member: User) => {
    const response = await fetch("/api/admin/winter-mission/draws", {
      headers: { Authorization:"Bearer " + await member.getIdToken() }, cache:"no-store",
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "讀取抽獎紀錄失敗");
    setRecords(data.records ?? []);
  },[]);

  useEffect(()=>{
    let generation=0;
    const unsubscribe=onAuthStateChanged(auth, member=>{
      const current=++generation;
      setUser(member);setRecords([]);setError("");setLoading(Boolean(member));
      if (!member) return;
      reload(member).catch(err=>{
        if(generation===current) setError(err instanceof Error ? err.message : "資料讀取失敗");
      }).finally(()=>{if(generation===current)setLoading(false)});
    });
    return ()=>{generation++;unsubscribe()};
  },[reload]);

  const shown=useMemo(()=>records.filter(record=>{
    const term=search.trim().toLocaleLowerCase();
    return (!term || [record.studentName,record.email,record.orderId,record.userId]
      .some(x=>x.toLocaleLowerCase().includes(term))) &&
      (filter==="all" || (filter==="problem" ? !record.awardValid || !record.orderValid : record.prizeKey===filter));
  }),[records,search,filter]);
  const missing=records.filter(x=>!x.awardValid || !x.orderValid).length;
  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-800 sm:px-6">
    <div className="mx-auto max-w-6xl space-y-5">
      <Link href="/admin" className="text-sm font-bold text-rose-700 underline">← 返回管理後台</Link>
      <header className="rounded-3xl bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-rose-900">🎁 冬日購課抽獎紀錄</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">查詢已完成的抽獎、得獎學生、獎品及實際入帳狀態。僅管理員可存取；不會修改任何獎勵。</p>
      </header>
      {!user && !loading && <p className="rounded-xl bg-white p-4">請先登入管理員帳號。</p>}
      {loading && <p role="status" className="rounded-xl bg-white p-4">正在讀取抽獎紀錄…</p>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
      {user && !loading && !error && <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-white p-5 shadow-sm"><p className="text-sm text-slate-500">已完成抽獎</p><p className="mt-2 text-3xl font-bold">{records.length}</p></div>
          <div className="rounded-2xl bg-white p-5 shadow-sm"><p className="text-sm text-slate-500">抽中免費課程</p><p className="mt-2 text-3xl font-bold">{records.filter(x=>["aerial","spin","private"].includes(x.prizeKey)).length}</p></div>
          <div className="col-span-2 rounded-2xl bg-white p-5 shadow-sm sm:col-span-1"><p className="text-sm text-slate-500">獎品或訂單待核對</p><p className={"mt-2 text-3xl font-bold "+(missing?"text-red-700":"")}>{missing}</p></div>
        </div>
        <div className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm sm:flex-row">
          <label className="flex-1 text-sm font-medium">搜尋學生或訂單
            <input type="search" value={search} onChange={e=>setSearch(e.target.value)}
              placeholder="學生姓名、Email 或訂單編號"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal" />
          </label>
          <label className="text-sm font-medium">依獎項篩選
            <select value={filter} onChange={e=>setFilter(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal sm:w-56">
              <option value="all">全部獎項</option>
              <option value="private">免費空瑜一對一</option><option value="spin">免費旋轉課</option>
              <option value="aerial">免費空瑜課</option><option value="eight">8 折券</option>
              <option value="eightfive">85 折券</option><option value="problem">獎品／訂單待核對</option>
            </select>
          </label>
          <button type="button" className="self-end rounded-xl border border-slate-200 px-4 py-2.5 font-semibold"
            onClick={()=>{if(!user)return;setLoading(true);setError("");
              reload(user).catch(e=>setError(e instanceof Error?e.message:"讀取失敗")).finally(()=>setLoading(false))}}>
            重新整理
          </button>
        </div>
        <p className="text-sm text-slate-500">顯示 {shown.length} / {records.length} 筆抽獎紀錄</p>
        <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
          <table className="min-w-[900px] w-full text-left text-sm">
            <thead className="bg-rose-50 text-rose-900"><tr>
              <th className="px-4 py-3">學生</th><th className="px-4 py-3">課卡／付款時間</th>
              <th className="px-4 py-3">抽獎時間</th><th className="px-4 py-3">獲得獎項</th>
              <th className="px-4 py-3">獎勵狀態</th><th className="px-4 py-3">有效期限</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">{shown.map(record=><tr key={record.orderId} className="align-top">
              <td className="px-4 py-3"><strong>{record.studentName}</strong><p className="text-xs text-slate-500">{record.email || "未填寫 Email"}</p><p className="mt-1 text-xs text-slate-400">訂單：{record.orderId.slice(0,20)}…</p></td>
              <td className="px-4 py-3">{record.packageName}<p className="text-xs text-slate-500">{formatTime(record.paymentReceivedAtMillis)}</p></td>
              <td className="whitespace-nowrap px-4 py-3">{formatTime(record.drawnAtMillis)}</td>
              <td className="px-4 py-3 font-semibold text-rose-800">{record.prizeName}</td>
              <td className="px-4 py-3">{!record.orderValid?"訂單待核對":!record.awardValid?"未找到獎品":statuses[record.awardStatus]||"待核對"}</td>
              <td className="whitespace-nowrap px-4 py-3">{record.expiresOn||"—"} 23:59</td>
            </tr>)}
            {shown.length===0 && <tr><td colSpan={6} className="p-10 text-center text-slate-500">目前沒有符合條件的抽獎紀錄。</td></tr>}
            </tbody>
          </table>
        </div>
      </>}
    </div>
  </main>;
}
