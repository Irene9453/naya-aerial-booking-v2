const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const order = "purchaseRequests/order1";
const draw = "winterMissionDraws/order1";
const audit = "winterMissionRefunds/order1";
const coupon = "userCoupons/winter_draw_order1";
const course = "winterMissionCourseRewards/winter_draw_order1";
const paidAt = Date.parse("2026-12-22T12:00:00+08:00");

function fixture({ existingPrize, rewardStatus, userId = "student", paymentStatus = "confirmed", allowed = true } = {}) {
  const data = new Map([
    ["users/admin", { role: "admin" }],
    ["users/student", { role: "student", points: 17 }],
    [order, { userId: "student", status: "completed", paymentStatus, paymentReceivedAtMillis: paidAt, packagePoints: 12 }],
  ]);
  if (existingPrize) {
    data.set(draw, { orderId: "order1", userId: "student", prizeKey: existingPrize, prizeName: "Test prize" });
    data.set(existingPrize === "eight" ? coupon : course, {
      userId, status: rewardStatus, source: "winter_mission_draw", couponId: "winter_draw_2026",
      orderId: "order1", prizeKey: existingPrize,
      ...(rewardStatus === "reserved" ? { purchaseRequestId: "order2" } : {}),
      ...(rewardStatus === "redeemed" ? { redeemedAt: paidAt, bookingId: "existing_booking" } : {}),
    });
  }
  let queue = Promise.resolve();
  const db = {
    collection: name => ({ doc: id => ({
      key: name + "/" + id,
      get: async () => ({ data: () => structuredClone(data.get(name + "/" + id)) }),
    }) }),
    runTransaction(fn) {
      const job = queue.then(async () => {
        const writes = [];
        const tx = {
          get: async ({ key }) => {
            assert.equal(writes.length, 0, "Firestore requires all reads before writes");
            return { exists: data.has(key), data: () => structuredClone(data.get(key)) };
          },
          update: ({ key }, patch) => writes.push({ key, patch, create: false }),
          create: ({ key }, patch) => writes.push({ key, patch, create: true }),
        };
        const result = await fn(tx);
        for (const write of writes) assert.equal(data.has(write.key), !write.create);
        for (const { key, patch } of writes) data.set(key, { ...data.get(key), ...patch });
        return result;
      });
      queue = job.catch(() => {});
      return job;
    },
  };
  const modules = {};
  function load(name) {
    if (modules[name]) return modules[name];
    const script = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, "..", name), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const module = { exports: {} };
    vm.runInNewContext(script, {
      module, exports: module.exports, Error, Date, console: { error() {} },
      require(id) {
        if (id === "next/server") return { NextResponse: { json: (body, options) => new Response(JSON.stringify(body), options) } };
        if (id === "firebase-admin/firestore") return { FieldValue: { serverTimestamp: () => paidAt } };
        if (id === "@/lib/firebaseAdmin") return { adminDb: db, adminAuth: { verifyIdToken: async uid => ({ uid }) } };
        if (id === "@/lib/winterRewardTestGuard") return { requireWinterRewardEmulator() {
          if (!allowed) throw new (load("lib/couponApiAuth.ts").CouponApiError)("Not in isolated test mode", 403);
        } };
        if (id.startsWith("@/lib/")) return load(id.slice(2) + ".ts");
        throw Error("Unknown import " + id);
      },
    }, { filename: name });
    return modules[name] = module.exports;
  }
  const post = (patch = {}, token = "admin") => load("app/api/admin/winter-mission/refunds/route.ts").POST(new Request("http://localhost/api/admin/winter-mission/refunds", {
    method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "record", orderId: "order1", reason: "核對測試退款", refundAlreadyCompleted: true, ...patch }),
  }));
  return { data, post };
}

test("refund lookup, unconfirmed refund, disabled mode, student and unpaid order never write", async () => {
  const f = fixture({ existingPrize: "eight", rewardStatus: "available" });
  const before = JSON.stringify([...f.data]);
  assert.equal((await f.post({ action: "inspect" })).status, 200);
  assert.equal((await f.post({ refundAlreadyCompleted: false })).status, 400);
  assert.equal((await f.post({}, "student")).status, 403);
  assert.equal(JSON.stringify([...f.data]), before);
  for (const [options, status] of [[{ allowed: false }, 403], [{ paymentStatus: "unpaid" }, 404]]) {
    const denied = fixture(options);
    assert.equal((await denied.post()).status, status);
    assert.equal(denied.data.has(audit), false);
  }
});

test("refund of undrawn paid order removes eligibility; repeated calls audit once", async () => {
  const f = fixture();
  const results = await Promise.all([f.post(), f.post()]);
  const payloads = await Promise.all(results.map(response => response.json()));
  assert.deepEqual(payloads.map(result => result.alreadyRecorded), [false, true]);
  assert(payloads.every(result => result.resolution === "no_draw"));
  assert.equal(f.data.get(order).paymentStatus, "refunded");
  assert.equal(f.data.get("users/student").points, 17);
});

for (const [existingPrize, key] of [["eight", coupon], ["private", course]]) {
  test("unused " + existingPrize + " prize is revoked without deleting draw", async () => {
    const f = fixture({ existingPrize, rewardStatus: "available", paymentStatus: "refunded" });
    const result = await (await f.post()).json();
    assert.equal(result.resolution, "revoked");
    assert.equal(f.data.get(key).status, "revoked");
    assert.equal(f.data.get(draw).prizeKey, existingPrize);
    assert.equal(f.data.get(audit).orderId, "order1");
  });
}

for (const [existingPrize, rewardStatus, key] of [["private", "redeemed", course], ["eight", "used", coupon], ["eight", "reserved", coupon]]) {
  test(rewardStatus + " prize is preserved and escalated", async () => {
    const f = fixture({ existingPrize, rewardStatus });
    const result = await (await f.post()).json();
    assert.equal(result.resolution, "manual_review");
    assert.equal(f.data.get(key).status, rewardStatus);
    assert.equal(f.data.get(audit).reviewReason, "reward_already_used_or_reserved");
    if (rewardStatus === "reserved") assert.equal(f.data.get(key).winterRefundReviewRequired, true);
    if (rewardStatus === "redeemed") assert.equal(f.data.get(key).bookingId, "existing_booking");
  });
}

test("inconsistent reward owner cannot be modified", async () => {
  const f = fixture({ existingPrize: "eight", rewardStatus: "available", userId: "other" });
  assert.equal((await (await f.post()).json()).resolution, "manual_review");
  assert.equal(f.data.get(coupon).status, "available");
  assert.equal(f.data.get(audit).reviewReason, "reward_data_mismatch");
});
