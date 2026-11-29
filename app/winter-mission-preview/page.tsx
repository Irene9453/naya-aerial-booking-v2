"use client";

import { useEffect, useState } from "react";

const QUESTIONS = [
  { question: "你的老師叫什麼名字", options: ["瑪雅", "喇牙", "娜婭", "咪呀"], answer: 2 },
  { question: "老師通常怎麼稱呼學生們？", options: ["欸", "娜比", "娜鼻", "娜裡"], answer: 1 },
  { question: "承上題，這個名字有什麼含意嗎？", options: ["沒有", "跟韓文的蝴蝶同音", "老師的鼻", "上課途中迷路的同學"], answer: 1 },
  { question: "老師是什麼星座？", options: ["天秤座", "雙魚座", "天蠍座", "射手座"], answer: 3 },
  { question: "每年十二月生日慶是誰的生日？", options: ["娜婭空瑜", "老師本人", "老師的好朋友", "老師第一位學生的生日"], answer: 1 },
  { question: "老師最愛的華語女歌手是誰？", options: ["田馥甄", "A-Lin", "蔡依林", "孫燕姿"], answer: 2 },
  { question: "如果老師突然中了樂透頭獎，最有可能做的第二件事是什麼？", options: ["立刻宣布空瑜課全部免費", "買下一間超大的教室，讓娜比們一起飛", "直接訂機票環遊世界", "還是乖乖去上班"], answer: 1 },
  { question: "下列哪一項最有可能出現在娜婭的課堂上？", options: ["老師說「這個很簡單」，全班卻開始哀嚎", "學生說「我做不到」，結果下一秒就成功", "大家練到一半，突然集體笑場", "以上皆是"], answer: 3 },
  { question: "娜婭希望學生上課時最常出現哪一種表情？", options: ["😍 成功解鎖動作的開心表情", "😱 看到新動作的驚恐表情", "😂 跟同學一起笑到不行", "以上皆是"], answer: 3 },
  { question: "老師當初為什麼開始接觸空中瑜伽？", options: ["因為想成為空瑜老師", "因為朋友推薦，想減肥", "因緣際會接觸，意外找到生活中的熱愛", "因為想在空中睡覺"], answer: 2 },
] as const;

const LETTER = `親愛的娜比：

沒想到吧！辛苦闖過十道題，最後還藏著一封老師想送給你的信。沒有什麼難以破解的空瑜神技，只有一點平常不好意思說出口的心裡話。

不知不覺，我們已經一起走過兩年多的時光。有些人從一開始就在，有些人最近才加入。無論認識多久，謝謝你願意走進我的教室。

剛出社會時，我其實也曾對工作和生活感到迷惘。每天努力上班、下班，好像什麼都沒不好，心裡卻總覺得少了一點值得期待的事情。

直到因緣際會接觸空中瑜伽。我開始期待下班後的練習，期待學會新動作，也期待發現自己原來可以做到更多。原來幸福不一定是多麼驚天動地的事，只要每天有一件喜歡的小事在等著，就足以讓普通的日子多一點光。

後來我開始教課，只是想分享這份快樂。沒想到會遇見這麼多可愛的你們。從第一次抓住掛布的緊張，到終於完成動作的笑容，當然還有課堂上的慘叫聲、吐槽和笑場，都是我很珍惜的回憶。

你們可能不知道，其實在我陪著你們進步的同時，你們也一直陪著我成長。

曾經，空中瑜伽成為我生活中的期待。而現在，我也希望我的課可以成為你們一週裡，小小的期待。

或許是忙碌工作後能放心放鬆的時刻，或許是挑戰自己成功後的小小成就，或許只是想到「啊，今天有空瑜課耶！」心情就會變好一點。

你不需要每堂課都進步，也不用每次都完成厲害的動作。生活已經有很多不得不努力的事情了，至少在這裡，希望你的努力是因為喜歡，而不是因為必須。

也希望不管未來還能不能一起上課，你都記得留一點時間給自己，找到能讓眼睛發亮、值得期待的事。

謝謝你願意相信我、包容老師偶爾的加碼，以及每一句「最後一次」背後可能藏著的最後億次。

我曾經因為空中瑜伽，找到了生活裡的光。現在回頭才發現，原來你們也一直是照亮我的那道光。

新年快樂！我們明年繼續一起飛吧。

Float with Strength. Find Yourself Within.

With love,
Naya ♡`;

const PRIZES = [
  { name: "免費空瑜一對一課程", weight: 1 },
  { name: "免費旋轉課程 1 堂", weight: 4 },
  { name: "免費空瑜課程一堂", weight: 10 },
  { name: "下次購課 8 折券", weight: 25 },
  { name: "下次購課 85 折券", weight: 60 },
] as const;
type Stage = "discover" | "intro" | "quiz" | "result";

export default function WinterMissionPreviewPage() {
  const [stage, setStage] = useState<Stage>("discover");
  const [position, setPosition] = useState(1);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [showLetter, setShowLetter] = useState(false);
  const [drawn, setDrawn] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(m.matches);
    const change = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    m.addEventListener("change", change);
    return () => m.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    if (stage !== "discover" || reducedMotion) return;
    const timer = window.setInterval(() => setPosition(p => (p + 1 + Math.floor(Math.random() * 3)) % 4), 6500);
    return () => window.clearInterval(timer);
  }, [stage, reducedMotion]);

  const score = QUESTIONS.reduce((sum, q, i) => sum + (answers[i] === q.answer ? 10 : 0), 0);
  const reward = score === 100 ? "65 折" : score === 90 ? "7 折" : score === 80 ? "8 折" : score >= 60 ? "85 折" : "9 折";
  const reset = () => { setStage("discover"); setPosition(1); setIndex(0); setAnswers({}); setShowLetter(false); setDrawn(null); };
  const positions = [{ top: "18%", right: "12%" }, { top: "37%", right: "19%" }, { top: "58%", right: "8%" }, { top: "73%", right: "22%" }];

  return <main className="relative min-h-screen overflow-hidden bg-gradient-to-b from-[#fff2f5] via-[#fffdfc] to-[#eaf6fb] px-4 py-10 text-slate-800">
    <div aria-hidden="true" className="pointer-events-none absolute -left-20 top-12 h-64 w-64 rounded-full bg-pink-200/30 blur-3xl" />
    <div aria-hidden="true" className="pointer-events-none absolute -right-20 bottom-10 h-72 w-72 rounded-full bg-sky-200/35 blur-3xl" />
    <div className="relative mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold tracking-[0.19em] text-rose-700">NAYA AERIAL · SECRET MISSION</span>
        <span className="rounded-full border border-rose-200 bg-white/85 px-3 py-1 text-xs font-bold text-rose-700">✨ 網頁試玩版</span>
      </div>
      <header className="rounded-[30px] border border-white/90 bg-white/85 px-5 py-9 text-center shadow-sm backdrop-blur">
        <p className="text-4xl">🎄🦋💌</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-rose-900">Naya’s Secret Mission</h1>
        <p className="mt-2 text-lg font-medium text-rose-700">娜婭的冬日秘密任務</p>
        <p className="mt-3 text-sm text-slate-600">Float with Strength. Find Yourself Within.</p>
      </header>
      {stage === "discover" && <section className="relative min-h-[380px] overflow-hidden rounded-[30px] border border-white bg-gradient-to-br from-white/90 via-rose-50/90 to-sky-100/70 p-7 shadow-sm">
        <p className="text-center text-sm leading-7 text-slate-600">Psst... 聽說這個冬天，娜婭在這裡藏了一個秘密。<br/>找找畫面裡漂浮的蝴蝶泡泡吧！</p>
        <button aria-label="點擊蝴蝶泡泡，發現秘密任務" onClick={() => setStage("intro")}
          className="absolute flex h-[86px] w-[86px] flex-col items-center justify-center rounded-full border border-white/90 bg-gradient-to-br from-sky-100/95 via-white to-pink-200/95 text-rose-800 shadow-[0_4px_35px_rgba(198,116,159,.32)] ring-2 ring-white/80 focus-visible:outline-2 focus-visible:outline-rose-600"
          style={{ ...positions[position], transition: reducedMotion ? "none" : "top 4s ease-in-out, right 4s ease-in-out" }}>
          <span className="text-4xl">🦋</span><span className="text-[11px] font-bold">點我看看</span>
        </button>
        <p className="absolute bottom-5 left-0 right-0 text-center text-xs text-slate-400">泡泡會慢慢移動，點一下就能開啟彩蛋</p>
      </section>}
      {stage === "intro" && <section className="space-y-5 rounded-[30px] bg-white p-7 text-center shadow-sm">
        <p className="text-5xl">💌</p>
        <h2 className="text-2xl font-bold text-rose-900">你發現娜婭的秘密了！</h2>
        <p className="leading-8 text-slate-600">這裡藏著 10 道小關卡、專屬購課優惠，還有一封老師想對你說的信。你真的了解娜婭嗎？</p>
        <p className="text-sm text-rose-700">10 題・每題 10 分・正式活動一人限挑戰一次</p>
        <button onClick={() => setStage("quiz")} className="w-full rounded-2xl bg-rose-700 px-5 py-4 font-bold text-white hover:bg-rose-800">🦋 開始秘密任務</button>
      </section>}
      {stage === "quiz" && <section className="space-y-5 rounded-[30px] bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center justify-between text-sm text-rose-700"><span>SECRET MISSION</span><span>{index + 1} / 10</span></div>
        <div className="flex gap-1.5">{QUESTIONS.map((_, i) => <div key={i} className={`h-2 flex-1 rounded-full ${i <= index ? "bg-rose-400" : "bg-rose-100"}`} />)}</div>
        <p className="text-sm text-slate-500">第 {index + 1} 題 · 每題 10 分</p>
        <h2 className="text-xl font-bold leading-8">{index + 1}. {QUESTIONS[index].question}</h2>
        <div className="space-y-2">{QUESTIONS[index].options.map((option,i) => <button key={i} onClick={() => setAnswers(prev => ({ ...prev, [index]: i }))} className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left transition ${answers[index] === i ? "border-rose-600 bg-rose-50" : "border-slate-200 hover:bg-slate-50"}`}>
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${answers[index] === i ? "bg-rose-700 text-white" : "bg-slate-100 text-slate-600"}`}>{"ABCD"[i]}</span>
          <span className="flex-1">{option}</span>{answers[index] === i && <span aria-hidden="true" className="text-rose-700">✓</span>}
        </button>)}</div>
        <div className="flex gap-3">
          <button disabled={index === 0} onClick={() => setIndex(i=>i-1)} className="rounded-xl border border-slate-200 px-4 py-3 disabled:opacity-30">上一題</button>
          <button disabled={answers[index] === undefined || (index === 9 && Object.keys(answers).length !== 10)}
            onClick={() => index === 9 ? setStage("result") : setIndex(i=>i+1)}
            className="ml-auto rounded-xl bg-rose-700 px-5 py-3 font-bold text-white disabled:opacity-35">
            {index === 9 ? "🎁 揭曉任務結果" : "下一題 →"}
          </button>
        </div>
      </section>}
      {stage === "result" && <section className="space-y-6 rounded-[30px] bg-white p-7 text-center shadow-sm">
        <p className="text-5xl">🎉🦋</p>
        <h2 className="text-2xl font-bold text-rose-900">秘密任務完成！</h2>
        <p className="text-slate-500">你的闖關成績</p>
        <p className="text-5xl font-bold text-rose-700">{score} <span className="text-xl text-slate-400">/ 100</span></p>
        <div className="rounded-2xl bg-rose-50 p-5"><p className="text-sm text-rose-800">解鎖專屬購課優惠</p><p className="mt-2 text-4xl font-bold text-rose-900">{reward}</p><p className="mt-2 text-xs text-rose-600">試玩結果，不會發放正式優惠券</p></div>
        <div className="space-y-4 rounded-2xl bg-[#fff9f4] p-5 text-left">
          <h3 className="text-center text-lg font-bold text-rose-900">💌 你有一封來自娜婭的秘密信件</h3>
          <button onClick={() => setShowLetter(v => !v)} className="w-full rounded-xl bg-rose-700 px-4 py-3 font-bold text-white">{showLetter ? "收起秘密信件" : "打開秘密信件"}</button>
          {showLetter && <article className="whitespace-pre-line text-sm leading-8 text-slate-700">{LETTER}</article>}
        </div>
        <div className="space-y-3 rounded-2xl bg-sky-50 p-5">
          <h3 className="font-bold text-sky-900">🎁 購課抽獎動畫模擬</h3>
          <p className="text-sm text-slate-600">正式活動是每筆符合資格的購課訂單可抽一次。這裡純粹體驗抽獎，不連接訂單或真實獎勵。</p>
          {drawn && <p role="status" className="rounded-xl bg-white p-4 font-bold text-rose-800">恭喜抽中：{drawn} 🎉</p>}
          <button onClick={() => { const roll=Math.floor(Math.random()*100);let cumulative=0;setDrawn(PRIZES.find(p=>(cumulative+=p.weight)>roll)?.name ?? PRIZES[4].name); }} className="w-full rounded-xl bg-amber-500 px-4 py-3 font-bold text-white">🎲 {drawn ? "再模擬抽一次" : "試試抽獎手氣"}</button>
        </div>
        <button onClick={reset} className="w-full rounded-xl border border-rose-300 px-4 py-3 font-semibold text-rose-800">↻ 重新玩一次</button>
      </section>}
      <footer className="pb-6 text-center text-xs leading-6 text-slate-500">此為獨立網頁試玩版，不需登入，不會讀取或修改會員帳號、課卡、點數、正式抽獎及優惠券資料。<br/>正式活動：2026/12/20–2027/1/5</footer>
    </div>
  </main>;
}
