const { test } = require("node:test");
const assert = require("node:assert/strict");

test("one-time course date repair contains exactly 18 unique IDs and shifts by 52 weeks", async () => {
  const { TARGET_IDS, SHIFT_MS } = await import("../scripts/repair-january-2027-classes.mjs");
  assert.equal(TARGET_IDS.length, 18);
  assert.equal(new Set(TARGET_IDS).size, 18);
  assert.equal(SHIFT_MS, 364 * 86400000);
  for (const [oldDate, expectedDate] of [
    ["2026-01-08", "2027-01-07"],
    ["2026-01-09", "2027-01-08"],
    ["2026-01-13", "2027-01-12"],
    ["2026-01-15", "2027-01-14"],
    ["2026-01-30", "2027-01-29"],
  ]) {
    const first = new Date(oldDate + "T10:00:00.000Z");
    const moved = new Date(first.getTime() + SHIFT_MS);
    assert.equal(moved.toISOString().slice(0, 10), expectedDate);
    assert.equal(moved.getUTCDay(), first.getUTCDay());
  }
});

test("migration rejects unexpected changes and preserves scheduled duration", async () => {
  const { validateClass, SHIFT_MS } = await import("../scripts/repair-january-2027-classes.mjs");
  const original = Date.parse("2026-01-13T10:10:00.000Z");
  const makeRow = (overrides = {}) => ({
    status: "open", bookedCount: 0, location: "松江南京｜A 教室",
    courseName: "空中瑜珈 Lv.1–2",
    createdAt: { toDate: () => new Date("2026-12-24T05:05:29.576Z") },
    startTime: { toMillis: () => original },
    endTime: { toMillis: () => original + 3600000 },
    ...overrides,
  });
  assert.equal(validateClass(makeRow()).alreadyFixed, false);
  assert.equal(validateClass(makeRow({startTime: {toMillis: () => original + SHIFT_MS}, endTime: {toMillis: () => original + SHIFT_MS + 3600000}})).alreadyFixed, true);
  assert.throws(() => validateClass(makeRow({bookedCount: 1})));
  assert.throws(() => validateClass(makeRow({status: "cancelled"})));
  assert.throws(() => validateClass(makeRow({createdAt: {toDate: () => new Date("2026-12-23T00:00:00Z")}})));
  assert.throws(() => validateClass(makeRow({startTime: {toMillis: () => Date.parse("2026-02-13T10:10:00Z")}})));
});
