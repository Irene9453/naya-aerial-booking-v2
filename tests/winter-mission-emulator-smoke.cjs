const assert = require('node:assert/strict');
assert.equal(process.env.FIREBASE_ADMIN_PROJECT_ID, 'demo-naya-aerial');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');
const {initializeApp} = require('firebase-admin/app');
const {getFirestore, Timestamp} = require('firebase-admin/firestore');
const {getAuth} = require('firebase-admin/auth');
const app = initializeApp({projectId:'demo-naya-aerial'});
const db = getFirestore(app);
const auth = getAuth(app);
const base = 'http://127.0.0.1:3301';
const run = `smoke${Date.now()}`;
async function user(role, tag) {
  const email = `${run}.${tag}@example.test`;
  const password = 'Local-Emu-Test-123!';
  const person = await auth.createUser({email,password,emailVerified:true});
  await db.doc(`users/${person.uid}`).set({role, displayName: tag, name:tag, points:24});
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
  const json = await res.json();
  assert.equal(res.status,200,JSON.stringify(json));
  return {uid:person.uid,token:json.idToken};
}
function order(uid, tag) {
  const orderId = `${run}-${tag}`;
  const data = {status:'completed',paymentStatus:'confirmed', paymentReceivedAtMillis:Date.parse('2026-12-22T02:00:00Z'),userId:uid,packagePoints:12,packageName:'emulator synthetic package'};
  return {orderId,orderRef:db.doc('purchaseRequests/'+orderId),data};
}
async function call(path,token,body,expected) {
  const res = await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:body?JSON.stringify(body):undefined});
  const json=await res.json();
  if (expected!=null) assert.equal(res.status,expected,JSON.stringify(json));
  return expected == null ? {status:res.status,body:json} : json;
}
async function main(){
  const admin=await user('admin','admin'), student=await user('student','student');
  const original=order(student.uid,'unused');
  await original.orderRef.set(original.data);
  const rewardId='winter_draw_'+original.orderId;
  const rewardRef=db.doc('winterMissionCourseRewards/'+rewardId);
  await db.doc('winterMissionDraws/'+original.orderId).set({orderId:original.orderId,userId:student.uid,prizeKey:'spin',prizeName:'免費旋轉課程 1 堂'});
  await rewardRef.set({orderId:original.orderId,userId:student.uid,prizeKey:'spin',status:'available',redeemedAt:null,expiresAtMillis:Date.parse('2027-06-22T02:00:00Z')});
  const path='/api/admin/winter-mission/refunds';
  const record={action:'record',orderId:original.orderId,refundAlreadyCompleted:true,reason:'模擬全額退款'};
  await call(path,student.token,record,403);
  assert.equal((await call(path,admin.token,{action:'inspect',orderId:original.orderId},200)).paymentStatus,'confirmed');
  assert.equal((await call(path,admin.token,record,200)).resolution,'revoked');
  assert.equal((await rewardRef.get()).data().status,'revoked');
  assert.equal((await original.orderRef.get()).data().paymentStatus,'refunded');
  assert.equal((await db.doc('users/'+student.uid).get()).data().points,24);
  assert.equal((await call(path,admin.token,record,200)).alreadyRecorded,true);
  console.log('PASS Firebase Emulator: permission, inspect, unused reward revocation, unchanged points, idempotency');
  await redemption({admin,student,path});
}
async function redemption({admin,student,path}) {
  const endpoint = '/api/winter-mission/rewards';
  async function seedPrize(tag, key, options={}) {
    const original = order(student.uid, tag);
    await original.orderRef.set(original.data);
    const rewardId = 'winter_draw_'+original.orderId;
    const rewardRef = db.doc('winterMissionCourseRewards/'+rewardId);
    await rewardRef.set({orderId:original.orderId,userId:student.uid,prizeKey:key,status:'available',redeemedAt:null,expiresAtMillis:Date.now()+86400000*100,...options});
    await db.doc('winterMissionDraws/'+original.orderId).set({orderId:original.orderId,userId:student.uid,prizeKey:key,prizeName:'測試獎品'});
    return {...original,rewardId,rewardRef};
  }
  async function seedClass(tag, name) {
    const id=run+'-'+tag;
    await db.doc('classes/'+id).set({status:'open',courseName:name,startTime:Timestamp.fromMillis(Date.now()+86400000),category:'regular',capacity:2,bookedCount:0});
    return id;
  }
  const [aerial,spin,oneOnOne,expired,a,b,c]=await Promise.all([
    seedPrize('aerial','aerial'),seedPrize('spin','spin'),seedPrize('private','private'),seedPrize('expired','aerial',{expiresAtMillis:Date.now()-5000}),
    seedClass('group-a','空瑜 Lv0-1'),seedClass('group-b','空中瑜伽'),seedClass('group-spin','旋轉空瑜'),
  ]);
  const listing = await call(endpoint,student.token,undefined,200);
  assert.ok(listing.rewards.find(x=>x.id===aerial.rewardId).classes.some(x=>x.id===a));
  assert.ok(!listing.rewards.find(x=>x.id===aerial.rewardId).classes.some(x=>x.id===c));
  assert.ok(listing.rewards.find(x=>x.id===spin.rewardId).classes.some(x=>x.id===c));
  assert.equal(listing.rewards.find(x=>x.id===oneOnOne.rewardId).classes.length,0);
  assert.equal(listing.rewards.find(x=>x.id===expired.rewardId).status,'expired');
  await call(endpoint,student.token,{rewardId:spin.rewardId,classId:a},409);
  await call(endpoint,student.token,{rewardId:oneOnOne.rewardId,classId:a},400);
  await call(endpoint,student.token,{rewardId:expired.rewardId,classId:a},409);
  const attempts = await Promise.all([a,b].map(classId=>call(endpoint,student.token,{rewardId:aerial.rewardId,classId},null)));
  assert.deepEqual(attempts.map(x=>x.status).sort(),[200,409]);
  const bookingId=attempts.find(x=>x.status===200).body.bookingId;
  const booking=(await db.doc('bookings/'+bookingId).get()).data();
  assert.equal(booking.paymentType,'winter_course_reward');
  assert.equal(booking.pointsUsed,0);
  assert.equal((await db.doc('classes/'+booking.classId).get()).data().bookedCount,1);
  assert.equal((await db.doc('users/'+student.uid).get()).data().points,24);
  assert.equal((await aerial.rewardRef.get()).data().status,'redeemed');
  assert.equal((await call(path,admin.token,{action:'record',orderId:aerial.orderId,refundAlreadyCompleted:true,reason:'測試兌換後退款'},200)).resolution,'manual_review');
  assert.equal((await aerial.rewardRef.get()).data().status,'redeemed');
  assert.equal((await db.doc('bookings/'+bookingId).get()).data().status,'booked');
  console.log('PASS Firebase Emulator: reward matching, expired/private rejected, concurrent one-use booking, no points charged, post-redemption refund preserves booking for review');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.terminate());
