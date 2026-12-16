// Offline, non-mutating tests: compile actual project helpers, no Firebase credentials.
const test = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadHelper(file) {
  const source = fs.readFileSync(path.resolve(process.cwd(),file),"utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  const module = { exports: {} };
  const sandbox = { module, exports: module.exports, Date, Math, Number, String, Error, Intl, Object };
  vm.runInNewContext(js,sandbox,{filename:file,timeout:1000});
  return module.exports;
}

const winter = loadHelper("lib/winterMission.ts");
const discount = loadHelper("lib/couponDiscount.ts");
const validity = loadHelper("lib/couponValidity.ts");

test("ten original questions and correct-answer sequence unchanged", () => {
  assert.equal(winter.QUESTIONS.length,10);
  assert.equal(winter.QUESTIONS.map(q => "ABCD"[q.answer]).join(""),"CB BDBCBDDC".replaceAll(" ",""));
  assert.equal(winter.QUESTIONS.every(q => q.options.length === 4),true);
});
test("all award brackets + purchases (NT$3,000)", () => {
  const rows = [[0,.9,2700],[50,.9,2700],[60,.85,2550],[70,.85,2550],
                [80,.8,2400],[90,.7,2100],[100,.65,1950]];
  for (const [score, rate, final] of rows) {
    const actual = winter.rewardForScore(score);
    assert.equal(actual.rate,rate,"score "+score);
    const coupon = {discountType:"percentage",discountRate:actual.rate};
    assert.equal(3000-discount.couponDiscountAmount(3000,coupon),final,"score "+score);
  }
});
test("six calendar months, Taiwan end-of-day, leap day fallback", () => {
  for(const [issued, expected] of [
    ["2026-12-20T14:00:00+08:00","2027-06-20"],
    ["2027-01-05T23:59:00+08:00","2027-07-05"],
    ["2026-08-31T20:00:00+08:00","2027-02-28"],
    ["2027-08-31T20:00:00+08:00","2028-02-29"]
  ]) {
    const x=winter.sixMonthExpiry(Date.parse(issued));
    assert.equal(x.expiresOn,expected);
    assert.equal(x.expiresAtMillis,Date.parse(expected+"T00:00:00+08:00")+86400000);
    assert.equal(validity.couponIsUsable({status:"available",...x},x.expiresAtMillis-1),true);
    assert.equal(validity.couponIsUsable({status:"available",...x},x.expiresAtMillis),false);
  }
});
test("not available when used or reserved, and cannot stack with a single-coupon checkout", () => {
  const record={status:"available",...winter.sixMonthExpiry(Date.parse("2026-12-21T12:00:00+08:00"))};
  assert.equal(validity.couponIsUsable(record,Date.parse("2027-01-01T00:00:00+08:00")),true);
  for(const status of ["reserved","used","revoked","expired"])assert.equal(validity.couponIsUsable({...record,status},Date.parse("2027-01-01T00:00:00+08:00")),false);
  const code=fs.readFileSync("app/buy-packages/page.tsx","utf8");
  assert.match(code,/const \[selectedCouponId, setSelectedCouponId\]/);
  assert.match(code,/selectedCoupon\?\.source === "user_coupon"/);
  assert.match(code,/api\/coupons\/purchase/);
});
test("quiz is one transaction, deterministic member coupon, and refuses re-submission", () => {
  const code=fs.readFileSync("app/api/winter-mission/route.ts","utf8");
  assert.match(code,/runTransaction/);
  assert.match(code,/winterMissionAttempts"\)\.doc\(uid\)/);
  assert.match(code,/winter_quiz_2026_" \+ uid/);
  assert.match(code,/if \(attempt\.exists\) throw/);
  assert.match(code,/if \(existingCoupon\.exists\) throw/);
  assert.match(code,/tx\.create\(attemptRef/);
  assert.match(code,/tx\.create\(couponRef/);
});
test("draw is a separate server page and one draw per confirmed paid order", () => {
  const quizPage=fs.readFileSync("app/winter-mission/page.tsx","utf8");
  const drawCode=fs.readFileSync("app/api/winter-mission/draw/route.ts","utf8");
  assert.doesNotMatch(quizPage,/購課即時抽獎|立即抽獎/);
  assert.match(drawCode,/order\.status !== "completed"/);
  assert.match(drawCode,/order\.paymentStatus !== "confirmed"/);
  assert.match(drawCode,/if \(drawSnap\.exists\) throw/);
  assert.match(drawCode,/tx\.create\(drawRef/);
  assert.equal(winter.DRAW_PRIZES.reduce((n,p)=>n+p.weight,0),100);
});
test("letter is revealed before coupon; no replay UI", () => {
  for(const file of ["app/winter-mission/page.tsx","app/winter-mission-preview/page.tsx"]){
    const code=fs.readFileSync(file,"utf8");
    assert.ok(code.indexOf("💌") < code.lastIndexOf("查看我的") || code.includes("letterRead"),file);
    assert.doesNotMatch(code,/重新玩一次/);
  }
});
