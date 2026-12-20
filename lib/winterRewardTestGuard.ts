import { CouponApiError } from "@/lib/couponApiAuth";

/**
 * Preview deployments may share production Firebase: never allow reward mutations there.
 * Only the explicitly deployed production site or a fully isolated local Firebase Emulator
 * may access winter course rewards/refund flows.
 */
export function requireWinterRewardEmulator() {
  const isolatedEmulator =
    process.env.NODE_ENV !== "production" &&
    process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR === "true" &&
    process.env.FIREBASE_ADMIN_PROJECT_ID === "demo-naya-aerial" &&
    process.env.FIRESTORE_EMULATOR_HOST === "127.0.0.1:8080" &&
    process.env.FIREBASE_AUTH_EMULATOR_HOST === "127.0.0.1:9099";
  const liveProduction =
    process.env.NODE_ENV === "production" &&
    process.env.VERCEL_ENV === "production" &&
    process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR !== "true" &&
    !process.env.FIRESTORE_EMULATOR_HOST &&
    !process.env.FIREBASE_AUTH_EMULATOR_HOST;
  if (!isolatedEmulator && !liveProduction) {
    throw new CouponApiError("此獎勵功能僅開放於正式網站。", 403);
  }
}
