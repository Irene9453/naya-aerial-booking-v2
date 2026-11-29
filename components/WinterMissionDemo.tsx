"use client";
import { useEffect, useState } from "react";

type Question = { question: string; options: string[] };
export default function WinterMissionDemo() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [position, setPosition] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/winter-mission/demo", { cache: "no-store" })
      .then(async r => { if (!r.ok) throw new Error("試玩題庫讀取失敗"); return r.json(); })
      .then(data => setQuestions(data.questions))
      .catch(e => setError(String(e.message)));
  }, []);
  const question = questions[position];
  return <section className="space-y-5 rounded-3xl border-2 border-dashed border-rose-200 bg-white p-6 shadow-sm">
    <div className="text-sm font-semibold tracking-wide text-rose-700">🎮 免登入試玩模式</div>
    <p className="text-sm leading-6 text-slate-600">可體驗全部十題與作答流程；試玩不會儲存作答結果、不計算正式成績、不領取優惠券，也不消耗每人一次的正式闖關機會。</p>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {!questions.length && !error && <p>正在載入題目…</p>}
    {done ? <div className="space-y-4 rounded-2xl bg-rose-50 p-6 text-center">
      <div className="text-4xl">🎉</div>
      <h2 className="text-xl font-bold">你已完成試玩！</h2>
      <p className="text-sm leading-7">正式活動會依答對題數計算分數、發放對應折價券，並讓每位完成者解鎖娜婭的秘密信件。這裡不顯示正式分數與獎品。</p>
      <button className="rounded-xl bg-rose-700 px-5 py-3 font-semibold text-white" onClick={() => {setDone(false);setPosition(0);setAnswers({});}}>重新試玩</button>
    </div> : question && <>
      <div className="flex justify-between text-sm text-slate-500"><span>第 {position+1} / {questions.length} 題</span><span>已回答 {Object.keys(answers).length} 題</span></div>
      <div className="h-2 rounded-full bg-rose-100"><div className="h-2 rounded-full bg-rose-500" style={{width: ((position+1)/questions.length*100)+"%"}} /></div>
      <h2 className="text-lg font-bold">{position+1}. {question.question}</h2>
      <div className="space-y-2">{question.options.map((option,i) => <button key={i} type="button" onClick={()=>setAnswers(old=>({...old,[position]:i}))}
          className={"w-full rounded-xl border p-3 text-left "+(answers[position]===i?"border-rose-600 bg-rose-50":"border-slate-200 hover:bg-slate-50")}>
        {"ABCD"[i]}. {option}
      </button>)}</div>
      <div className="flex justify-between gap-3">
        <button type="button" disabled={position===0} onClick={()=>setPosition(i=>i-1)} className="rounded-xl border px-4 py-3 disabled:opacity-40">上一題</button>
        {position<questions.length-1 ?
          <button type="button" disabled={answers[position]===undefined} onClick={()=>setPosition(i=>i+1)} className="rounded-xl bg-rose-700 px-4 py-3 font-semibold text-white disabled:opacity-40">下一題</button> :
          <button type="button" disabled={Object.keys(answers).length!==questions.length} onClick={()=>setDone(true)} className="rounded-xl bg-rose-700 px-4 py-3 font-semibold text-white disabled:opacity-40">完成試玩</button>}
      </div>
    </>}
  </section>;
}
