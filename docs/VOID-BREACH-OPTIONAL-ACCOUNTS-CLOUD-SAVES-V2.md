# VOID BREACH — Optional Accounts & Cloud Saves (V2)

**Status:** Architecture / implementation plan. Not deployed. Registration must remain closed until the responsible adult operator reviews the privacy, age, and safety requirements.

## Product decisions

- **Intended audience: 13+.** This is HRR's product target, not a legal compliance conclusion. Keep registration disabled until a responsible adult operator reviews age-screening, parental-consent, privacy, and safety requirements for the actual service.

- Playing as a guest remains available. A guest save stays in that browser/device only.
- Signing in is optional. Account creation and login use a unique username and password only; do not collect an email address and do not add Google sign-in.
- A signed-in account gets automatic cloud saving of the current personal-record phase (stats, achievements, and preferences) and can retrieve those fields on another device. Coins, ships, weapons, and permanent upgrades remain browser-local until a separately validated, server-authoritative economy is implemented.
- Manual save-file export/import is removed only after cloud saving and guest-to-account migration have been implemented and tested.
- Do not introduce an arbitrary coin-balance cap. Reject malformed/negative values, but do not solve the exploit by imposing a guessed maximum.
- Never silently overwrite a guest save with an empty cloud save, or a cloud save with a local save. Conflicts require an explicit, clearly explained choice.
- Public usernames may be used on a future leaderboard. Do not make email addresses, password data, recovery-code hashes, or account identifiers public.

## What was found in the current project (9 Dec 2026)

- The production game on `main` stores its player save in browser localStorage (`vb_save`) and has the portable Save Manager in `void-breach/game.js`.
- The current backup validator checks the save's structure and numeric shape, not whether coins were actually earned. The browser then imports the resulting `bank` value. Removing the backup UI alone would not fix this: localStorage and the running browser code are controlled by the player.
- The existing account work is in draft PR #1 and is based on a branch that is now behind/diverged from current `main`. Do not merge that branch directly.
- The deployed Cloudflare Worker named `hrr-player-auth` currently responds with a Hello World placeholder. Its settings already include a D1 binding named `DB` and a Firebase service-account secret binding. The secret itself must never be printed or committed.
- The existing D1 database already has `accounts` and `recovery_codes` tables. The account table has username normalization, password hash/salt/iteration columns, and a Firebase UID. This is a useful starting point, not proof that authentication is working.
- The old draft's game-sync module sends the browser's bank value into Firestore with `setDoc`. Do not reuse that write path for authoritative currency.

## Implementation status on the v2 development branch

The following source has been added on branch `feature/void-breach-optional-cloud-accounts-v2`; it is not deployed:

- Worker source for username/password registration, sign-in, one-time recovery codes, password change, account deletion, Firebase custom-token minting, Firebase ID-token verification, CORS, HMAC-based throttling, and personal cloud-save endpoints. Account deletion uses a narrowly allowlisted Firestore Admin batch for known legacy player documents because the browser rules do not grant access to those paths.
- A staging-only Wrangler configuration whose Worker name is `hrr-player-auth-staging` and whose D1 database ID is deliberately a placeholder. It does not target the existing production Worker or database.
- A username/password account page with registration disabled unless the Worker health endpoint explicitly reports registration enabled.
- A non-effective privacy planning draft.
- Game bootstrap and personal-record sync. It syncs personal stats, achievements, and settings only. Coins, ships, weapons, and permanent upgrades remain local and are not transferred between devices.
- A 16-test Node suite for Worker input validation, password/username validation, registration gating, CORS preflight, request-size/content-type handling, route matching, and disabled economy routes. A GitHub Actions workflow runs the suite on relevant pull-request changes.

The cloud-save endpoint uses revisioned writes. The initial insert is only allowed at revision 0; later writes use an `UPDATE ... WHERE revision = expectedRevision` check. This prevents accidental last-write-wins overwrites when two devices update the same account at once.

**The Save Manager has not been removed.** The current cloud sync does not yet cover purchased inventory, permanent upgrades or spendable coins. Removing local export/import before full progression sync and safe guest migration would put guest progress at risk.

## Security boundary: the bank is server-owned

The cloud account's spendable coin balance must never be accepted from a browser save payload.

1. The Worker owns the wallet balance in D1.
2. The client asks the Worker to purchase an item by item ID. The Worker reads the official server-side price, checks ownership and balance, then performs the debit and inventory grant in one D1 transaction/batch with an idempotency key.
3. The client cannot choose a price, provide a replacement balance, add an inventory item, or write wallet/ledger rows.
4. Every wallet change is recorded in an append-only transaction ledger. A repeated request with the same idempotency key must not charge or grant twice.
5. Firestore rules must not permit client writes to the authoritative wallet, purchases, or cloud save. Prefer D1 behind the Worker as the source of truth for game-account saves and wallet data.
6. A one-time run ticket can stop replaying the same run claim, but it does **not** prove that the player actually earned the submitted reward.

### Important anti-cheat limitation

VOID BREACH currently runs its gameplay and coin calculation in JavaScript in the player's browser. A modified browser can forge a run result too. Therefore, a Worker that simply accepts `{ earnedCoins: 999999 }` would only move the exploit from a JSON backup to an API request.

To make cloud coins genuinely authoritative, the server must calculate/verify rewards from evidence it can validate independently—for example, a deterministic replay verifier or server-authoritative simulation. The browser must not submit the final coin amount as truth. Until that validator exists and is tested, do not enable cloud coin rewards or cloud purchases. This is the key release gate for the exploit fix.

This requirement is about preventing the current client-edited bank exploit. It is not a promise that all possible forms of game cheating can be eliminated.

## Username/password authentication

Use the existing D1 `accounts` table as the account index:

- Normalize usernames consistently (ASCII letters, digits, underscore; case-insensitive uniqueness).
- Passwords are never stored in plaintext, reversible form, localStorage, or logs. Store a unique random salt and a slow password hash per account.
- Cloudflare Workers supports Web Crypto. PBKDF2-HMAC-SHA256 is a potential supported baseline; benchmark the OWASP-recommended 600,000 iterations in the deployed Worker before choosing a production setting. Argon2id is OWASP's preferred choice when an appropriate supported implementation is available.
- Use generic login failure messages so the endpoint does not reveal whether a username exists.
- Rate-limit registration, login attempts, and recovery-code attempts. Keep passwords and recovery codes out of logs.
- Do not rely on browser-only age checks as the complete age/privacy safeguard.
- Because there is no email address, provide one-time recovery codes at account creation. Store only salted hashes, show the codes once, and explain that losing both password and recovery codes means the account cannot be recovered through email. A recovery code must be single-use.
- The Worker can mint a Firebase custom token for the account's Firebase UID if Firebase Authentication is still needed for the existing ratings/profile features. The Firebase service-account secret stays only in the Worker secret store; never in GitHub or frontend code.

## Cloud save and progression separation

Keep the saved data split by trust level:

- **Personal/cloud-synced data:** settings, personal stats, achievements, and personal bests may be synced, but client-submitted stats must not be treated as verified competition results or used to award coins.
- **Spendable coins:** only the D1 wallet.
- **Purchased inventory and permanent paid upgrades:** stored in server-owned inventory/upgrade rows and changed only by validated Worker operations.
- **Selection fields:** server verifies that the selected ship/weapon is already owned.
- **Unlocks based on milestones:** only grant server-side after a trusted milestone validator exists. Client-reported kills/wins cannot be treated as verified proof.

A future leaderboard must use server-verified run results, not values copied from localStorage or blindly synced from the browser.

## Proposed Worker API (all protected endpoints require a verified signed-in identity)

- `POST /api/auth/register` — create username/password account; return Firebase custom token and one-time recovery codes.
- `POST /api/auth/login` — verify username/password; return Firebase custom token.
- `POST /api/auth/recover` — consume a one-time recovery code and replace the password.
- `GET /api/game/save` / `PUT /api/game/save` — read/write allowlisted personal save fields only; never accept wallet or purchased inventory fields.
- `GET /api/game/wallet` — return authoritative balance and inventory.
- `POST /api/game/purchases` — accept item ID + idempotency key only; server decides price, checks balance, debits, and grants item.
- `POST /api/game/runs/start` / `POST /api/game/runs/finish` — future run session and independent replay/result validation. Do not credit rewards until validation is implemented.

The Worker must verify Firebase ID tokens (signature, issuer, audience, expiry) for protected calls. Do not trust a UID supplied in the request body.

## D1 migration planned for this branch

The accompanying migration adds:
- `game_saves` for allowlisted non-wallet save fields;
- `wallets` for the authoritative spendable balance;
- `wallet_transactions` for the audit/idempotency ledger;
- `account_inventory` and `account_upgrades` for server-controlled purchases;
- `run_sessions` for future one-time run claims.

The migration is a source file only. It has **not** been applied to the live D1 database.

Before new account registration is enabled, all normalized usernames reserved by the previous Firebase/Firestore account system must be reconciled and inserted into the D1 `legacy_username_reservations` table. D1 remains the single source of truth for usernames for new accounts; new accounts do not create a second username registry in Firestore.

## Guest-to-account migration and backup removal

Existing local progress needs special treatment:

- Do not destroy or overwrite the current local save during account creation.
- Show an explicit migration preview and make the source/destination clear.
- Never copy the old local `bank` into the authoritative cloud wallet: the old bank has no trustworthy proof of origin, so the current exploit could be migrated.
- Keep the original guest save intact locally during the transition. Decide and communicate how legacy purchased inventory is handled; do not silently convert unverified local inventory into server-verified inventory.
- If cloud loading fails, leave the local save untouched and report that sync is unavailable.
- Remove the Save Manager button, modal, import/export code, and backup-specific reset logic only after cloud sync, recovery, and migration are tested. Guests will then have local-only saves and must be told that clearing browser data can erase them.

## Release checklist

- [ ] Worker routes and input validation implemented; no production deploy from this planning branch.
- [ ] Username uniqueness tested under concurrent registrations.
- [ ] Password hashing, login, generic errors, rate limiting, and one-time recovery-code use tested.
- [ ] Firebase custom-token sign-in and ID-token verification tested without exposing service-account secrets.
- [ ] The staging service account has the required Firestore document-delete permission; account deletion is tested end-to-end, including users with and without legacy documents.
- [ ] D1 migration tested against a disposable/staging database before any production migration.
- [ ] Firestore rules prevent browser writes to authoritative game-save, wallet, and inventory data.
- [ ] A modified local `bank`, forged save payload, forged client reward, and replayed purchase/run request cannot increase a cloud wallet.
- [ ] Purchases are atomic and idempotent; insufficient balances do not grant items.
- [ ] Account switching, logout, device switching, offline mode, and failed sync tested.
- [ ] Guest save is preserved on registration, login, sync conflicts, and network failure.
- [ ] Only after those tests: remove manual backup UI and code.
- [ ] Responsible adult operator reviews audience/age requirements, privacy notice, data retention, account recovery, and any required parental-consent process before enabling public registration. This draft is not a legal compliance determination.

## References

- [Cloudflare Workers Web Crypto](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/)
- [Cloudflare D1 prepared statements](https://developers.cloudflare.com/d1/worker-api/prepared-statements/)
- [Firebase custom token requirements](https://firebase.google.com/docs/auth/admin/create-custom-tokens)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
