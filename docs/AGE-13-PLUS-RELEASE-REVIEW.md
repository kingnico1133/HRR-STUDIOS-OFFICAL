# HRR Studios — 13+ Audience and Release Review (DRAFT)

**Status: planning draft only. Not an effective policy and not approved for publication.**

## Proposed audience

HRR Studios is considering positioning its public website and VOID BREACH as intended for people aged 13 and older. This is an intended-audience statement, not proof of legal compliance or an age-verification system.

## Before activating a 13+ policy

A responsible adult who has authority to operate HRR Studios must review the actual service, its audience, content, data flows, vendors, and applicable legal obligations. The adult must decide whether the service is general-audience or child-directed based on the full facts—not merely the label.

Review at minimum:

- Whether the game, website, marketing, art, and activities are directed to children under 13.
- Whether any information is collected from visitors or players, including IP/device logs, analytics, ratings, authentication identifiers, usernames, and support messages.
- Whether Firebase, Cloudflare, GitHub Pages, or other vendors receive or process personal information, and their retention/deletion settings.
- Whether an age screen is appropriate, how it handles an under-13 response, and whether it avoids collecting a full birth date unnecessarily.
- Whether parental consent or other COPPA obligations apply to the actual service.
- Whether state privacy laws, international visitors, consumer-protection rules, and accessibility requirements apply.
- How account deletion, recovery, moderation, incident response, and data retention work.

## Proposed age-screen behavior for review

If approved by the adult operator and counsel where appropriate, consider a neutral age screen before game/account access:

1. Ask only whether the visitor is 13 or older; do not ask for their birth date unless a reviewed legal design requires it.
2. If the visitor selects under 13, do not allow access to the covered service.
3. Do not store the answer as a profile attribute or use it for advertising.
4. Decide whether the decision persists only for the browser session or longer, after privacy review.
5. Ensure every entry point is covered: homepage, direct game URL, embedded game, account page, and any future standalone game URL.
6. Do not describe a self-declared age screen as robust age verification; it can be bypassed.

## Current technical boundaries

- The live site has not been changed by this draft.
- The account system in PR #14 remains a draft and registration remains disabled.
- The planned account recovery uses one-time recovery codes, not email reset links.
- Cloud sync currently excludes coins, purchased ships/weapons, and upgrades.
- The local guest game economy is client-controlled and is not cheat-proof.

## Release gate

Do not publish an age restriction, activate an age screen, open registration, or claim COPPA/legal compliance until the responsible adult operator has reviewed and approved the final policy and implementation.
