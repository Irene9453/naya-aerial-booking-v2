import { CouponApiError } from "@/lib/couponApiAuth";

/** Do not let a Preview build that shares live Firebase mutate event rewards. */
export function requireWinterRewardEmulator() {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR !== "true" ||
    process.env.FIREBASE_ADMIN_PROJECT_ID !== "demo-naya-aerial" ||
    process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080" ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099"
  ) {
    throw new CouponApiError("此功能目前只開放於獨立測試環境。", 403);
  }
}
