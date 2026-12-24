const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const root = process.env.NAYA_TEST_SOURCE_ROOT || path.resolve(__dirname, "..");

function fixture() {
  let classesReads = 0;
  let verified = 0;
  let adminRole = "admin";
  let tokenResult = "admin";
  const docs = [
    { id: "c1", data: () => ({ courseName: "空中瑜珈 Lv.1–2", location: "松江南京｜C教室", startTime: { toMillis: () => 1800000000000 }, status: "open", capacity: 8, bookedCount: 0, pointsRequired: 3 }) },
  ];
  const adminAuth = {
    verifyIdToken: async token => { verified++; if (token === "bad") throw Error("bad token"); return { uid: tokenResult }; },
  };
  const adminDb = { collection: name => {
    if (name === "users") return { doc: uid => ({ get: async () => ({ exists: uid === "admin", data: () => ({role:adminRole}) }) }) };
    if (name === "classes") return { get: async () => { classesReads++; return { docs }; } };
    throw Error("unknown collection");
  }};
  const module = {exports:{}};
  const source = fs.readFileSync(path.join(root,"app/api/admin/classes/list/route.ts"),"utf8");
  const code = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(code,{
    module,exports:module.exports,console:{error:()=>{}},
    process:{env:{FIREBASE_ADMIN_PROJECT_ID:"naya-aerial-booking",NEXT_PUBLIC_FIREBASE_PROJECT_ID:"naya-aerial-booking"}},
    require:id=>{
      if(id==="next/server")return {NextResponse:{json:(data,opt)=>new Response(JSON.stringify(data),{status:opt?.status??200,headers:opt?.headers})}};
      if(id==="@/lib/firebaseAdmin")return {adminAuth,adminDb};
      throw Error("unknown import "+id);
    },
  });
  const request = token => new Request("https://example.test/api/admin/classes/list",{headers:token?{authorization:"Bearer "+token}:{}});
  return { GET:module.exports.GET,request,stats:()=>({classesReads,verified}),setRole:role=>adminRole=role,setTokenId:v=>tokenResult=v,docs };
}
test("authenticated admin gets real classes and uncached response",async()=>{
  const f=fixture();const r=await f.GET(f.request("yes"));assert.equal(r.status,200);
  const x=await r.json();assert.equal(x.count,1);assert.equal(x.classes[0].location,"松江南京｜C教室");
  assert.equal(x.classes[0].startTimeMillis,1800000000000);
  assert.match(r.headers.get("cache-control"),/no-store/);
  assert.equal(f.stats().classesReads,1);
});
test("missing and bad token cannot query classes",async()=>{
  const f=fixture();assert.equal((await f.GET(f.request(null))).status,401);assert.equal((await f.GET(f.request("bad"))).status,401);
  assert.equal(f.stats().classesReads,0);
});
test("nonadmin and missing admin profile cannot query classes",async()=>{
  const f=fixture();f.setRole("student");assert.equal((await f.GET(f.request("yes"))).status,403);
  f.setTokenId("missing");assert.equal((await f.GET(f.request("yes"))).status,403);
  assert.equal(f.stats().classesReads,0);
});
test("frontend never accepts an empty cache as definitive zero",()=>{
  const code=fs.readFileSync(path.join(root,"app/admin/page.tsx"),"utf8");
  assert.match(code,/if \(nextClasses\.length === 0\)/);
  assert.match(code,/void verifyClassesWithServer\(\)/);
  assert.match(code,/\/api\/admin\/classes\/list/);
  assert.match(code,/Timestamp\.fromMillis/);
});
