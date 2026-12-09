const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const root = process.env.NAYA_TEST_SOURCE_ROOT || path.resolve(__dirname, "..");

function fixture(overrides = {}) {
  const users = new Map([
    ["admin", { role: "admin" }],
    ["student", { role: "student", email: "chan771227@yahoo.com.tw" }],
  ]);
  const account = {
    email: "chan771227@yahoo.com.tw",
    emailVerified: false,
    disabled: false,
    ...overrides,
  };
  const calls = [];
  const adminDb = {
    collection: name => ({
      doc: id => ({
        get: async () => {
          if (name !== "users") throw Error("unexpected collection");
          return { exists: users.has(id), data: () => users.get(id) };
        },
      }),
    }),
  };
  const adminAuth = {
    verifyIdToken: async token => {
      if (token === "bad") throw Error("invalid token");
      return { uid: token };
    },
    getUser: async id => {
      calls.push(["getUser", id]);
      if (overrides.authMissing) throw Error("not found");
      return account;
    },
    generateEmailVerificationLink: async email => {
      calls.push(["generate", email]);
      return "https://example.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=MOCK";
    },
  };
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(root, "app/api/admin/email-verification-link/route.ts"), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  vm.runInNewContext(js, {
    module, exports: module.exports, console: { error: () => {} },
    require: id => {
      if (id === "next/server") return { NextResponse: { json: (data, opts) =>
        new Response(JSON.stringify(data), { status: opts?.status ?? 200, headers: opts?.headers }) } };
      if (id === "@/lib/firebaseAdmin") return { adminAuth, adminDb };
      throw Error("unexpected import " + id);
    },
  });
  const makeRequest = (token, body = { studentId: "student" }) => new Request(
    "https://example.com/api/admin/email-verification-link", {
      method: "POST",
      headers: { authorization: token ? "Bearer " + token : "", "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }
  );
  return { post: module.exports.POST, makeRequest, calls, users, account };
}

test("admin generates single Firebase link for matching existing unverified student", async () => {
  const f = fixture();
  const response = await f.post(f.makeRequest("admin", { studentId: "student", email: "attacker@example.com" }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.success, true);
  assert.equal(body.email, "chan771227@yahoo.com.tw");
  assert.match(body.verificationUrl, /mode=verifyEmail/);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.deepEqual(f.calls, [["getUser", "student"], ["generate", "chan771227@yahoo.com.tw"]]);
});

test("student cannot generate a link for other student", async () => {
  const f = fixture();
  assert.equal((await f.post(f.makeRequest("student"))).status, 403);
  assert.equal(f.calls.length, 0);
});
test("missing and invalid credentials denied", async () => {
  const f = fixture();
  assert.equal((await f.post(f.makeRequest(null))).status, 401);
  assert.equal((await f.post(f.makeRequest("bad"))).status, 401);
  assert.equal(f.calls.length, 0);
});
test("invalid student identifiers and malformed JSON rejected", async () => {
  const f = fixture();
  for (const body of [{ studentId: "../admin" }, { studentId: "a/b" }, {}, "broken{"]) {
    assert.equal((await f.post(f.makeRequest("admin", body))).status, 400);
  }
  assert.equal(f.calls.length, 0);
});
test("missing student or admin profile rejected", async () => {
  const f = fixture();
  f.users.delete("student");
  assert.equal((await f.post(f.makeRequest("admin"))).status, 404);
  assert.equal(f.calls.length, 0);
  f.users.delete("admin");
  assert.equal((await f.post(f.makeRequest("admin"))).status, 403);
});
test("mismatched profile email cannot generate email verification URL", async () => {
  const f = fixture({ email: "other@example.com" });
  assert.equal((await f.post(f.makeRequest("admin"))).status, 409);
  assert.deepEqual(f.calls, [["getUser", "student"]]);
});
test("already verified and disabled accounts do not get new URLs", async () => {
  for (const state of [{ emailVerified: true }, { disabled: true }, { email: null }]) {
    const f = fixture(state);
    assert.equal((await f.post(f.makeRequest("admin"))).status, 409);
    assert.equal(f.calls.some(call => call[0] === "generate"), false);
  }
});
test("Firebase lookup failure stays generic and does not leak links", async () => {
  const f = fixture({ authMissing: true });
  const response = await f.post(f.makeRequest("admin"));
  assert.equal(response.status, 500);
  const body = await response.json();
  assert.equal(body.verificationUrl, undefined);
});
