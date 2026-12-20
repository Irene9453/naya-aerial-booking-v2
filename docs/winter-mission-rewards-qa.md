# Winter Mission rewards – isolated QA

Rewards added here are disabled on hosted Preview and Production. Use the local Auth and Firestore emulators with the **demo-naya-aerial** dummy project and only synthetic data. Do not run this against deployed Firebase.

- Admin purchase requests: look up a winter order by ID, then explicitly record an externally completed **full** refund. This records the status and handles the event reward; it does not move money, adjust points, or cancel a booking. An unused reward is revoked; a reserved/used reward or inconsistent data is recorded for manual review. The original draw is kept.
- The member page and the separate purchase-draw page link to the free-course rewards page. Eligible aerial and spin group bookings consume the award once and cost zero points. One-on-one is arranged with the teacher, not auto-booked.
- Do not enable production: booking cancellation (including whole-class cancellation), private-class fulfillment, and the mapping against the real course catalog still need release validation.

```sh
node --test tests/winter-mission-refunds.test.cjs
```

For the smoke test start the Auth and Firestore emulators on 127.0.0.1 ports 9099 and 8080 with project demo-naya-aerial. In a separate terminal, leave production credentials unset and run the app locally:

```sh
export NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true
export NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-naya-aerial
export NEXT_PUBLIC_FIREBASE_API_KEY=fake-api-key
export NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-naya-aerial.firebaseapp.com
export FIREBASE_ADMIN_PROJECT_ID=demo-naya-aerial
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
export FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
npm run dev -- --webpack --hostname 127.0.0.1 --port 3301
```

Using the same emulator variables in the test shell:

```sh
node tests/winter-mission-emulator-smoke.cjs
```
