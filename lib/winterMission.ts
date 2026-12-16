// Naya's Secret Mission — fixed 2026/27 campaign rules.
// Correct answers are server-owned; do not ship this module to client components.
export const MISSION_START = Date.parse("2026-12-20T00:00:00+08:00");
export const MISSION_END = Date.parse("2027-01-06T00:00:00+08:00");
export const DRAW_END = Date.parse("2027-01-11T00:00:00+08:00");

export const QUESTIONS = [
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

export const publicQuestions = QUESTIONS.map(({ question, options }) => ({ question, options }));
export function rewardForScore(score: number) {
  if (score === 100) return { rate: 0.65, label: "65 折" };
  if (score === 90) return { rate: 0.7, label: "7 折" };
  if (score === 80) return { rate: 0.8, label: "8 折" };
  if (score >= 60) return { rate: 0.85, label: "85 折" };
  return { rate: 0.9, label: "9 折" };
}
export const DRAW_PRIZES = [
  { key: "private", name: "免費空瑜一對一課程", weight: 1, kind: "course" },
  { key: "spin", name: "免費旋轉課程 1 堂", weight: 4, kind: "course" },
  { key: "aerial", name: "免費空瑜課程一堂", weight: 10, kind: "course" },
  { key: "eight", name: "下次購課 8 折券", weight: 25, kind: "coupon", rate: 0.8 },
  { key: "eightfive", name: "下次購課 85 折券", weight: 60, kind: "coupon", rate: 0.85 },
] as const;
// Calendar months rather than 180 days: Taiwan-local date anniversary.
export function sixMonthExpiry(now: number) {
  const local = new Date(now + 8 * 3600000);
  const year = local.getUTCFullYear(), month = local.getUTCMonth(), day = local.getUTCDate();
  const targetMonth = new Date(Date.UTC(year, month + 6, 1));
  const targetYear = targetMonth.getUTCFullYear(), targetM = targetMonth.getUTCMonth();
  const maxDay = new Date(Date.UTC(targetYear, targetM + 1, 0)).getUTCDate();
  const expiryDay = Math.min(day, maxDay);
  const expiresOn = new Date(Date.UTC(targetYear, targetM, expiryDay)).toISOString().slice(0, 10);
  const expiresAtMillis = Date.parse(expiresOn + "T00:00:00+08:00") + 86400000;
  return { expiryMode: "date", expiresAtMillis, expiresOn };
}
export const LETTER = `親愛的娜比：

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
