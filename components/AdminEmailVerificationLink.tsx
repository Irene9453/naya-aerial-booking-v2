"use client";

import { useMemo, useState } from "react";
import { auth } from "@/lib/firebase";

type Student = { id: string; name: string; nickname?: string; email: string; role: string };

export default function AdminEmailVerificationLink({ students }: { students: Student[] }) {
  const [search, setSearch] = useState("");
  const [studentId, setStudentId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");
  const [issuedEmail, setIssuedEmail] = useState("");

  const matching = useMemo(() => {
    const term = search.trim().toLowerCase();
    return students.filter(s => s.role === "student" &&
      (!term || [s.name, s.nickname, s.email].some(v => v?.toLowerCase().includes(term)))
    ).slice(0, 40);
  }, [students, search]);
  const selected = students.find(s => s.role === "student" && s.id === studentId);

  function selectStudent(id: string) {
    setStudentId(id);
    setLink("");
    setIssuedEmail("");
    setMessage("");
  }

  async function generate() {
    if (!selected || busy) return;
    const user = auth.currentUser;
    if (!user) { setMessage("請重新登入管理員帳號。"); return; }
    setBusy(true);
    setMessage("");
    setLink("");
    setIssuedEmail("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/email-verification-link", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: selected.id }),
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || result.success !== true ||
          typeof result.verificationUrl !== "string" || typeof result.email !== "string") {
        throw new Error(result.error || "產生驗證連結失敗。");
      }
      setLink(result.verificationUrl);
      setIssuedEmail(result.email);
      setMessage("已產生專屬連結。請複製網址，用自己的信箱寄到下方學生信箱。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "產生失敗，請稍後再試。");
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setMessage("驗證連結已複製。請只寄給此學生本人。");
    } catch {
      setMessage("無法自動複製，請長按下方網址手動複製。");
    }
  }

  return (
    <div className="space-y-4 p-4 sm:p-5">
      <p className="text-sm leading-6 text-slate-600">
        給收不到 Firebase 驗證信的學生使用。系統只產生連結，<strong>不會寄信、也不會直接將信箱設為已驗證</strong>。
        請將網址只寄到學生在 Firebase 登記的 Email；持有連結者可完成驗證，請勿公開或轉傳至其他通訊管道。
      </p>
      <label className="block text-sm font-semibold text-slate-700">
        搜尋學生姓名或 Email
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="輸入姓名或 Email"
          className="mt-2 w-full rounded-lg border border-slate-300 p-3" />
      </label>
      <label className="block text-sm font-semibold text-slate-700">
        選擇學生
        <select value={studentId} onChange={e => selectStudent(e.target.value)}
          className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3">
          <option value="">請選擇學生會員</option>
          {matching.map(s => (
            <option key={s.id} value={s.id}>{s.name || s.nickname || "未命名"}（{s.email}）</option>
          ))}
        </select>
      </label>
      {selected && <p className="text-sm text-slate-700">目前選擇：<strong>{selected.email}</strong></p>}
      <button type="button" onClick={() => void generate()} disabled={!selected || busy}
        className="rounded-xl bg-sky-700 px-5 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
        {busy ? "產生中……" : "產生此學生的 Email 驗證連結"}
      </button>
      {message && <p role="status" className="text-sm text-slate-700">{message}</p>}
      {link && (
        <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
          <p className="font-semibold text-slate-900">專屬驗證連結（僅供 {issuedEmail} 使用）</p>
          <textarea readOnly value={link} rows={4} aria-label="Email 驗證連結"
            className="w-full resize-none rounded-lg border border-slate-300 bg-white p-3 text-xs" />
          <button type="button" onClick={() => void copyLink()}
            className="rounded-lg border border-sky-600 px-4 py-2 font-semibold text-sky-800">
            複製連結
          </button>
          <p className="text-xs text-amber-900">連結屬於敏感資訊。學生完成驗證後即不需要再使用，請勿貼在群組或公開頁面。</p>
        </div>
      )}
    </div>
  );
}
