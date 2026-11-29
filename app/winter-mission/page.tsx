"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged, signInWithEmailAndPassword, setPersistence, browserLocalPersistence, browserSessionPersistence, inMemoryPersistence } from "firebase/auth";
import { auth } from "@/lib/firebase";

type Question = { question: string; options: readonly string[] };
type Mission = { questions: Question[]; active: boolean; completed: boolean; score: number | null; reward: string | null; letter: string | null };
type DrawOrder = { id: string; packageName: string; claimed: boolean; prize: string | null };
export default function WinterMissionPage() {
  const [token, setToken] = useState("");
  const [authChecking, setAuthChecking] = useState(true);
  const [mission, setMission] = useState<Mission | null>(null);
  const [orders, setOrders] = useState<DrawOrder[]>([]);
  const [drawOpen, setDrawOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [letterOpen, setLetterOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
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
    const [m, d] = await Promise.all([api("/api/winter-mission"), api("/api/winter-mission/draw")]);
    setMission(m); setOrders(d.orders); setDrawOpen(d.drawOpen);
  }, [api]);
  useEffect(() => { const unsubscribe = onAuthStateChanged(auth, user => { setAuthChecking(false);
    if (!user) { setToken(""); setMission(null); setError(""); return; }
    setToken(user.uid); setError(""); refresh().catch(e => setError(e.message));
  }); return () => unsubscribe(); }, [refresh]);
  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loginBusy) return;
    setLoginBusy(true); setError("");
    try {
      // Avoid cross-page navigation entirely: especially important for iOS in-app browsers.
      try { await setPersistence(auth, browserLocalPersistence); }
      catch {
        try { await setPersistence(auth, browserSessionPersistence); }
        catch { await setPersistence(auth, inMemoryPersistence); }
      }
      const result = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (!result.user.emailVerified) {
        setError("此帳號尚未完成 Email 驗證，請先至會員中心完成驗證。");
        return;
      }
      // Auth state listener loads the mission on this very page, no route transition.
      setPassword("");
    } catch (e) {
      const code = typeof e === "object" && e && "code" in e ? String(e.code) : "";
      if (["auth/invalid-credential","auth/wrong-password","auth/user-not-found"].includes(code)) setError("Email 或密碼不正確。");
      else if (code === "auth/too-many-requests") setError("登入嘗試過多，請稍後重試。");
      else setError("登入失敗，請確認網路或使用 Safari 開啟此頁。");
    } finally { setLoginBusy(false); }
  }
  async function submit() {
    if (Object.keys(answers).length !== 10 || busy || !window.confirm("每人只能提交一次，確認送出答案嗎？")) return;
    setBusy(true); setError("");
    try { await api("/api/winter-mission", "POST", { answers: Array.from({ length: 10 }, (_, i) => answers[i]) });
      await refresh(); setLetterOpen(true);
    } catch(e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function draw(orderId: string) {
    if (busy || !window.confirm("此筆訂單只有一次抽獎機會，現在開始抽獎嗎？")) return;
    setBusy(true); setError("");
    try { const result = await api("/api/winter-mission/draw", "POST", { orderId });
      window.alert("🎉 恭喜抽中：" + result.prize + "\n獎勵有效至 " + result.expiresOn);
      await refresh();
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
      {error && <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</div>}
      {authChecking ? <div className="rounded-xl bg-white p-5">正在確認會員登入狀態…</div> : !token ? <form onSubmit={login} className="space-y-4 rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-rose-800">🔐 會員登入後即可參加</h2>
            <p className="text-sm leading-6 text-slate-600">直接在此登入，不需切換頁面。活動於 2026/12/20 開始，正式闖關每人限一次。</p>
            <label htmlFor="winter-email" className="block text-sm font-semibold">會員 Email</label>
            <input id="winter-email" type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} className="w-full rounded-xl border border-slate-300 p-3" placeholder="請輸入 Email"/>
            <label htmlFor="winter-password" className="block text-sm font-semibold">密碼</label>
            <input id="winter-password" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} className="w-full rounded-xl border border-slate-300 p-3" placeholder="請輸入密碼"/>
            <button disabled={loginBusy} type="submit" className="w-full rounded-xl bg-rose-700 p-3 font-semibold text-white disabled:opacity-40">{loginBusy ? "正在登入…" : "登入並進入冬日任務"}</button>
            <Link href="/forgot-password" className="block text-center text-sm text-rose-700 underline">忘記密碼？</Link>
          </form>
        : !mission ? <div className="rounded-xl bg-white p-5">{error ? "會員已登入，但活動資料無法載入。請查看上方錯誤訊息。" : "正在讀取活動資料…"}</div>
        : mission.completed ? <section className="space-y-4 rounded-3xl bg-white p-6 shadow-sm">
            <div className="text-center text-4xl">🎉</div>
            <h2 className="text-center text-2xl font-bold">任務完成！{mission.score} 分</h2>
            <p className="text-center text-rose-700">你的 {mission.reward} 折扣優惠已發送至會員帳號。</p>
            <button className="w-full rounded-xl bg-rose-700 p-3 font-semibold text-white" onClick={() => setLetterOpen(v => !v)}>
              {letterOpen ? "收起秘密信件" : "💌 開啟娜婭的秘密信件"}
            </button>
            {letterOpen && <article className="whitespace-pre-line rounded-2xl bg-rose-50 p-6 leading-8 text-slate-700">{mission.letter}</article>}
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
      {token && mission && <section className="space-y-4 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold">🎁 購課即時抽獎</h2>
        <p className="text-sm text-slate-600">2027/1/5 前符合資格的課程點數購買訂單，每筆可抽一次；抽獎開放至 1/10，100% 有獎。</p>
        {orders.length === 0 ? <p className="text-sm text-slate-500">尚無符合資格的購課訂單。</p>
          : orders.map(o => <div key={o.id} className="flex items-center justify-between gap-3 rounded-xl border p-3">
            <div><div className="font-medium">{o.packageName}</div><div className="text-xs text-slate-500">{o.claimed ? "已抽中：" + o.prize : "待抽獎"}</div></div>
            {!o.claimed && <button disabled={!drawOpen || busy} onClick={() => draw(o.id)} className="rounded-xl bg-amber-500 px-4 py-2 font-medium text-white disabled:opacity-40">立即抽獎</button>}
          </div>)}
      </section>}
      <p className="text-center text-xs text-slate-500">Float with Strength. Find Yourself Within.</p>
    </div>
  </main>;
}
