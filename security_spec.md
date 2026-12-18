# VoltSense Firestore Security Specification

## 1. Data Invariants

1. **Identity Isolation**: Every user profile document at `/users/{userId}` can only be read, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == userId`. Collection listing on `/users` is strictly denied (`allow list: if false`).
2. **Parent Existence (Master Gate)**: No subcollection document (`settings`, `readings`, `appliances`, `predictions`) may be created unless the parent `/users/{userId}` document exists and `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
3. **Owner Binding & Immutability**: Every subcollection document must declare `ownerId == request.auth.uid` on creation, and `ownerId` and `createdAt` must remain immutable across updates.
4. **Strict Key & Type Enforcement**: All writes validate required keys, forbid unknown shadow keys via `hasOnly(...)` / `affectedKeys().hasOnly(...)`, enforce string lengths and regex patterns, and restrict bounded arrays (`tariffSlabs <= 6`, `recommendations <= 5`).
5. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps must strictly equal `request.time`.
6. **Path ID Hardening**: All document IDs (`userId`, `settingId`, `readingId`, `applianceId`, `predictionId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unauthenticated Read/Write**: Unauthenticated user attempts `get` or `create` on `/users/u1/readings/r1` -> `PERMISSION_DENIED`.
2. **Cross-User Spoofed Read**: Authenticated user `u2` attempts `get` or `list` on `/users/u1/readings` -> `PERMISSION_DENIED`.
3. **Unverified Email Write**: Authenticated user `u1` with `email_verified: false` attempts to create `/users/u1/readings/r1` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Create**: User `u1` attempts to create `/users/u1/readings/r1` with `ownerId: "u2"` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: User `u1` creates a reading with an extra undocumented field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Orphaned Subcollection Write**: User `u1` attempts to create `/users/u1/readings/r1` before `/users/u1` exists -> `PERMISSION_DENIED`.
7. **ID Poisoning**: User `u1` attempts to create a reading with a 300-character or invalid-character ID `bad/../../id` -> `PERMISSION_DENIED`.
8. **Type Poisoning on Update**: User `u1` attempts to update `unitsKwh` on `/users/u1/readings/r1` with a string `"500"` or negative `-10` -> `PERMISSION_DENIED`.
9. **Immutable Field Tampering**: User `u1` attempts to mutate `createdAt` or `ownerId` during an `update` -> `PERMISSION_DENIED`.
10. **Client-Forged Timestamp**: User `u1` submits a static past `Date` for `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
11. **Unbounded Array / Denial-of-Wallet**: User `u1` submits `tariffSlabs` with 15 items (> 6 limit) or `recommendations` with 20 items (> 5 limit) -> `PERMISSION_DENIED`.
12. **PII Blanket List Scraping**: Authenticated user `u1` attempts `list` on `/users` collection -> `PERMISSION_DENIED`.
