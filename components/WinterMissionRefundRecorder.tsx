"use client";

import { useState, type FormEvent } from "react";
import { auth } from "@/lib/firebase";

type RefundResult = {
  orderId: string;
  packageName: string;
  paymentStatus: string;
  prizeName: string | null;
  resolution: "no_draw" | "revoked" | "manual_review" | null;
  alreadyRecorded: boolean;
};

const resolutionText = {
  no_draw: "此訂單尚未抽獎，已停用抽獎資格。",
  revoked: "未使用的獎品已收回，保留抽獎紀錄。",
  manual_review: "獎品已使用、保留或資料需核對，請人工處理；系統未扣回點數或取消預約。",
};

export default function WinterMissionRefundRecorder() {
  const [orderId, setOrderId] = useState("");
  const [reason, setReason] = useState("");
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [result, setResult] = useState<RefundResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR !== "true") return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const action = result ? "record" : "inspect";
    if (result && (result.orderId !== orderId.trim() || result.resolution || !isConfirmed)) return;
    setBusy(true);
    setError("");
    try {
      const user = auth.currentUser;
      if (!user) throw Error("請先登入管理員。");
      const response = await fetch("/api/admin/winter-mission/refunds", {
        method: "POST",
        headers: { Authorization: `Bearer ${await user.getIdToken()}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action, orderId: orderId.trim(), reason, refundAlreadyCompleted: isConfirmed }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw Error(data.error ?? "退款紀錄處理失敗。");
      setResult(data);
    } catch (error) {
      setError(error instanceof Error ? error.message : "退款紀錄處理失敗。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mt-5 rounded-xl border border-slate-200 p-4 text-sm text-slate-800">
      <summary className="cursor-pointer font-semibold">冬日活動退款登記（僅限本機測試）</summary>
      <p className="my-3">僅登記已在原付款管道完成的全額退款，並處理活動獎品。此操作不會退回款項或調整點數。</p>
      <form className="space-y-3" onSubmit={submit}>
        <label className="block">
          訂單編號
          <input required disabled={busy} className="mt-1 block w-full rounded-lg border p-2" value={orderId} onChange={event => {
            setOrderId(event.target.value);
            setResult(null);
            setReason("");
            setIsConfirmed(false);
            setError("");
          }} />
        </label>
        {result && (
          <div className="rounded-lg bg-slate-50 p-3">
            <p>{result.packageName}｜{result.paymentStatus === "refunded" ? "已退款" : "已收款"}</p>
            <p>獎品：{result.prizeName ?? "尚未抽獎"}</p>
            {result.resolution && <p role="status">{resolutionText[result.resolution]}</p>}
          </div>
        )}
        {result && !result.resolution && (
          <>
            <label className="block">
              登記原因
              <textarea required minLength={2} maxLength={500} disabled={busy} className="mt-1 block w-full rounded-lg border p-2" value={reason} onChange={event => setReason(event.target.value)} />
            </label>
            <label className="flex items-center gap-2">
              <input required disabled={busy} type="checkbox" checked={isConfirmed} onChange={event => setIsConfirmed(event.target.checked)} />
              我已核對此訂單，並確認原付款管道已完成全額退款。
            </label>
          </>
        )}
        {!result?.resolution && <button disabled={busy || (!!result && !isConfirmed)} className="rounded-lg bg-slate-900 px-4 py-2 text-white disabled:opacity-50">
          {busy ? "處理中…" : result ? "登記已退款並處理獎品" : "查核訂單"}
        </button>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
      </form>
    </details>
  );
}
