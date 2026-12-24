// One-time, production-only data repair approved on 2026-12-24.
// The 18 original Firestore class IDs are preserved. Only startTime/endTime change.
// Remove the build hook immediately after a verified successful migration.
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

export const TARGET_IDS = Object.freeze([
  "2fZYt40NHLvXxjKOtdo2", "3VbPHuaEUWeu7a5Zvy1X",
  "6blljr4JFcn2UcMdyHn7", "AspkRAZg5TkM6ORSR5PZ",
  "GaCk8G7Y4WLmv0mmipkk", "N10r3EXwTXUkMDpb0oKA",
  "O8ugcim6paCRcjoYGcZm", "VkSEwfzM8ks0wwE3s2Oy",
  "XddwuMCWm9lLS3QOmefP", "Y5OvDUif1NxljoyGKuW1",
  "argXqlRdkvDSvjEIQfFn", "egRI1LtkIh9UqUCv2jTy",
  "g6bsKAodor6aLz86LnO6", "ikJBLkhYM9ZwsnmNYZue",
  "k9nw51mOttRz4NrKXPUt", "mFRw0XynovEJ8LqzdJp2",
  "ry72zGx8JxumMlGAo1Ge", "sEZPaZ3mtkeCCJuhRs8p",
]);
export const SHIFT_MS = 364 * 24 * 60 * 60 * 1000;
const JAN_2026 = Date.parse("2026-01-01T00:00:00.000Z");
const FEB_2026 = Date.parse("2026-02-01T00:00:00.000Z");

export function validateClass(row) {
  const start = row?.startTime?.toMillis?.();
  const end = row?.endTime?.toMillis?.();
  const created = row?.createdAt?.toDate?.();
  const oldStart = start >= JAN_2026 && start < FEB_2026;
  const alreadyFixed = start >= JAN_2026 + SHIFT_MS &&
      start < FEB_2026 + SHIFT_MS;
  if (row?.status !== "open" || row?.bookedCount !== 0 ||
      !created || created.toISOString().slice(0, 10) !== "2026-12-24" ||
      !row?.courseName || !row?.location ||
      !Number.isFinite(start) || !Number.isFinite(end) ||
      !(oldStart || alreadyFixed) ||
      end <= start || end - start > 3 * 60 * 60 * 1000) {
    throw new Error("Class correction stopped: a target is missing or has changed.");
  }
  return { start, end, alreadyFixed };
}

async function main() {
  if (process.env.VERCEL_ENV !== "production") {
    console.log("January 2027 class repair: skipped outside production.");
    return;
  }
  if (process.env.VERCEL_GIT_COMMIT_REF &&
      process.env.VERCEL_GIT_COMMIT_REF !== "main") {
    throw new Error("Class repair allowed only on production main.");
  }
  if (TARGET_IDS.length !== 18 || new Set(TARGET_IDS).size !== 18 ||
      process.env.FIREBASE_ADMIN_PROJECT_ID !== "naya-aerial-booking" ||
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== "naya-aerial-booking") {
    throw new Error("Class repair stopped: unexpected project or target IDs.");
  }
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!clientEmail || !privateKey) {
    throw new Error("Class repair stopped: missing service credentials.");
  }

  const app = initializeApp({
    projectId: "naya-aerial-booking",
    credential: cert({ projectId: "naya-aerial-booking", clientEmail, privateKey }),
  }, "one-time-2027-class-date-repair");
  const db = getFirestore(app);

  // No active bookings or other January 2027 classes may be affected.
  const bookingDocs = await db.collection("bookings")
    .where("classId", "in", [...TARGET_IDS]).get();
  if (bookingDocs.docs.some(doc => doc.data().status === "booked")) {
    throw new Error("Class repair stopped: active bookings exist.");
  }
  const futureDocs = await db.collection("classes")
    .where("startTime", ">=", Timestamp.fromMillis(JAN_2026 + SHIFT_MS))
    .where("startTime", "<", Timestamp.fromMillis(FEB_2026 + SHIFT_MS)).get();
  if (!futureDocs.empty) {
    throw new Error("Class repair stopped: January 2027 classes already exist; review manually.");
  }

  const refs = TARGET_IDS.map(id => db.collection("classes").doc(id));
  const result = await db.runTransaction(async tx => {
    const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
    const updates = [];
    let alreadyFixed = 0;
    for (let i=0; i<snapshots.length; i++) {
      if (!snapshots[i].exists) throw new Error("Class repair stopped: missing target.");
      const row = validateClass(snapshots[i].data());
      if (row.alreadyFixed) {
        alreadyFixed++;
        continue;
      }
      updates.push({ ref: refs[i], start: row.start + SHIFT_MS, end: row.end + SHIFT_MS });
    }
    for (const item of updates) {
      tx.update(item.ref, {
        startTime: Timestamp.fromMillis(item.start),
        endTime: Timestamp.fromMillis(item.end),
      });
    }
    return { updated: updates.length, alreadyFixed };
  });
  if (result.updated + result.alreadyFixed !== 18) throw new Error("Repair count mismatch.");
  console.log("Class correction completed:", JSON.stringify(result));
}
await main();
