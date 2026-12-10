# HRR Studios — Privacy Notice (DRAFT)

**Planning draft only. Not effective, not legal advice, and not approved for publication.** A responsible adult operator must verify every statement against the live service, vendor configuration, and applicable law before this is published.

## Proposed account design

The proposed account system uses a username and password. It is designed not to request a player's email address. Account recovery is planned through one-time recovery codes shown when the account is created. A recovery code is consumed when used. If all unused codes are lost, recovery may not be possible.

## Guest play

Guest progress is stored in the browser on the player's device. Clearing browser storage or changing devices may erase or make that progress unavailable.

## Proposed account cloud data

The first cloud-save phase is limited to personal game statistics, achievements, and preferences. Banked coins, owned ships/weapons, and permanent upgrades are not part of cloud sync. Cloud-submitted personal statistics are not independently verified and must not be used for prizes, rewards, or competitive leaderboards.

## Data that must be inventoried before publication

The operator must confirm whether and why the service processes:
- Account usernames and password hashes.
- Recovery-code hashes and account security records.
- Game statistics, achievements, and preferences.
- Vote/rating records and aggregate feedback.
- IP addresses, request logs, device/browser metadata, and security/rate-limit signals.
- Firebase/Cloudflare/GitHub service logs and other vendor telemetry.

Do not claim "no data collection" or "no tracking" until every application, host, SDK, database, and vendor is checked.

## Third-party providers

The operator must identify each provider, what data it receives, where it processes data, its retention practices, and links to its current privacy terms. Current code references Firebase services and Cloudflare Workers/D1 in the development design; actual deployed configuration must be checked.

## User choices and requests

Before launch, define and test how users can change passwords, use recovery codes, delete accounts, and request deletion of any related records. Define retention periods and what happens to backups and security logs.

## Children and age policy

HRR Studios is considering a 13+ intended audience. This statement alone does not establish that the service is not child-directed or remove legal obligations. The adult operator must review audience classification, age-screen behavior, parental consent requirements, and applicable privacy laws before release.
