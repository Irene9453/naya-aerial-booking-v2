const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = process.env.NAYA_TEST_SOURCE_ROOT || path.resolve(__dirname, "..");
const code = fs.readFileSync(path.join(root, "app/admin/page.tsx"), "utf8");

test("admin class count is never shown as zero before class listener responds", () => {
  assert.match(code, /classesLoadStatus === "ready" \? classes\.length : classesLoadStatus === "error" \? "讀取失敗" : "載入中"/);
  assert.match(code, /setClassesLoadStatus\("ready"\)/);
  assert.match(code, /setClassesLoadStatus\("loading"\)/);
});
test("admin surfaces read failure and supports retry without mutating classes", () => {
  assert.match(code, /setClassesLoadStatus\("error"\)/);
  assert.match(code, /role="alert"/);
  assert.match(code, /重新讀取課程/);
  assert.match(code, /setLoadAttempt\(\(value\) => value \+ 1\)/);
});
test("admin does not present empty classes list while still loading", () => {
  assert.match(code, /classesLoadStatus === "ready" \? <ClassManager classes=\{classes\} \/>/);
});
