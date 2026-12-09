const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = process.env.NAYA_TEST_SOURCE_ROOT || path.resolve(__dirname, "..");
const admin = fs.readFileSync(path.join(root, "app/admin/page.tsx"), "utf8");

test("admin page does not forcibly redirect to login when Firebase session is absent", () => {
  assert.match(admin, /if \(!user\)\s*\{[\s\S]*?setMessage\([\s\S]*?finishLoading\(\);[\s\S]*?return;/);
  assert.doesNotMatch(admin, /router\.replace\("\/login\?redirect=\/admin"\)/);
});
test("admin page reports missing profile and role mismatch without navigation loop", () => {
  assert.match(admin, /找不到會員資料/);
  assert.match(admin, /不是管理員/);
  assert.doesNotMatch(admin, /router\.replace\("\/member"\)/);
});
test("preview recovery page links to real admin without changing auth credentials", () => {
  assert.match(admin, /https:\/\/naya-aerial-booking-v2\.vercel\.app\/admin/);
  assert.match(admin, /前往正式後台/);
});
