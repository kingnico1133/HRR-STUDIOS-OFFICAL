# HRR Player Auth Worker

**Development source only. This Worker has not been deployed.**

## Current architecture

- Username/password credentials are verified by this Worker.
- Passwords are stored as per-account salted PBKDF2-HMAC-SHA256 hashes (600,000 iterations).
- Firebase custom tokens are minted server-side using the existing `FIREBASE_SERVICE_ACCOUNT_JSON` secret. The secret is never committed.
- Firebase ID tokens are verified by the Worker before account or cloud-save access.
- Account deletion uses the Worker service account to remove a fixed allowlist of legacy Firestore player documents in one batch, then deletes the Firebase Auth identity and D1 account. Browser Firestore rules do not grant access to those legacy profile paths.
- One-time recovery codes are displayed once and stored as salted SHA-256 hashes. They have high random entropy and are single use.
- Public registration is disabled by default through `REGISTRATION_ENABLED = false`.
- Cloud saves include personal stats, achievements and preferences only. They exclude bank, coin rewards, purchased inventory and permanent paid upgrades.

## Required secrets (not in Git)

Set through Cloudflare secret management only:
- `FIREBASE_SERVICE_ACCOUNT_JSON`: a service-account JSON configured only as a Worker secret. For staging account deletion, confirm it has permission to delete the known legacy Firestore documents through the Firestore API.
- `RATE_LIMIT_SECRET`: a new random secret used to HMAC short-lived rate-limit buckets.

Never paste either secret into GitHub, a chat, source files, or logs.

## Audience and release gate

The planned account experience has an intended audience of **13+**. This is a product target only, not a legal determination. Keep `REGISTRATION_ENABLED = false` until a responsible adult operator has reviewed the applicable age/guardian requirements, privacy notice, retention, account recovery/deletion, and the actual deployed service. Do not add a birth-date field or collect extra identity data merely to create an age gate without that review.

## Staging-first requirements

1. Create a separate staging D1 database. Do not apply the migration to the current production database for testing.
2. Apply the v2 D1 migration to staging.
3. Replace the placeholder `database_id` in `wrangler.toml` with the ID of that newly created staging database. The supplied config deliberately uses a staging Worker name and does not point at the existing production database.
4. Before enabling registrations, import normalized usernames already reserved by the previous Firestore account system into `legacy_username_reservations`. This avoids collisions with any legacy accounts.
5. Set the two secrets in the staging Worker. The Firebase service-account secret must be deliberately added to staging by the account operator; it is not copied from the current Worker.
6. Keep `REGISTRATION_ENABLED = false` until a responsible adult operator has reviewed privacy, age, consent, retention and recovery requirements.
7. Benchmark PBKDF2 under the actual Worker plan. The supplied Wrangler file requests a 30,000 ms CPU budget; confirm the account plan and costs before deployment.
8. Confirm the staging service account has the required Firestore document-delete permission, then test Firebase custom-token sign-in, ID-token verification, account recovery, deletion (with and without legacy docs), and CORS from the exact GitHub Pages origin.

## Local validation

From this folder, run `npm test` with Node.js 20 or later. The 16-test suite covers username/password validation, the cloud-save allowlist, CORS and preflight, request content-type and size limits, route matching, the registration gate, safe legacy Firestore deletion paths, and the disabled economy API. The current branch's GitHub Actions push and pull-request runs both passed. The D1 migration and optimistic-revision SQL were separately exercised against SQLite in a temporary in-memory database.

## API

- `GET /api/health`
- `POST /api/auth/register` — disabled unless Worker variable `REGISTRATION_ENABLED` is explicitly set to `true`.
- `POST /api/auth/login`
- `POST /api/auth/recover` — consumes one unused recovery code.
- `GET /api/auth/me` — requires Firebase ID token.
- `POST /api/auth/change-password` — requires Firebase ID token and current password.
- `POST /api/auth/verify-password` — verifies the current password before the browser starts account deletion.
- `POST /api/auth/delete` — requires Firebase ID token and current password; Worker-side Firestore cleanup requires the service account's datastore delete permission.
- `GET /api/game/save` — requires Firebase ID token.
- `PUT /api/game/save` — requires Firebase ID token and optimistic revision.

All protected routes expect `Authorization: Bearer <Firebase ID token>`.

## Anti-cheat boundary

The existing game calculates run rewards inside browser JavaScript. This Worker therefore does **not** expose a reward or purchase endpoint, and it rejects economy API paths. A client-supplied earned-coin count is not proof of a valid run. Cloud currency and purchases remain disabled until a replay verifier or authoritative game simulation can independently validate the result. Do not copy the local `bank` value into D1 or a cloud save.

## Notes

- Cloud-saved stats are player-submitted personal records, not verified competition results. Do not use them for public leaderboards, rewards or unlock eligibility.
- Guest saves remain local.
- The Save Manager is deliberately not removed by this PR. Remove it only after complete cloud progression, guest migration and recovery have passed staging tests.
- The D1 migration is a source file only; it has not been applied to the live database.
