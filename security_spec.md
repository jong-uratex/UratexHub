# Uratex Suite Firestore Security Specification

## 1. Data Invariants
- Every user-owned document lives under `/users/{userId}` and MUST only be read, listed, created, updated, or deleted when `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.uid == userId`.
- All path variables (`userId`, `presetId`, `linkId`, `docId`, `activityId`) MUST match `^[a-zA-Z0-9_\-]+$` with length <= 128.
- Owner/UID fields (`uid`, `ownerId`) are immutable and MUST equal `request.auth.uid`.
- Creation timestamps (`createdAt`) and mutation timestamps (`updatedAt`, `lastLoginAt`) MUST strictly equal `request.time`.
- Shadow/extra fields are rejected on every create via `keys().hasAll(...) && keys().hasOnly(...)` and on every update via `diff(existing()).affectedKeys().hasOnly(...)`.
- PII (`email`, `displayName`, `photoURL`, signature contact fields) is strictly owner-only (`request.auth.uid == userId`); blanket `isSignedIn()` reads are forbidden.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/uid1`.
2. Unverified email (`email_verified: false`) attempting write to `/users/uid1`.
3. Cross-user read (`uid2` reading `/users/uid1` or `/users/uid1/shortLinks/lnk1`).
4. Cross-user list (`uid2` listing `/users/uid1/qrPresets`).
5. Identity spoofing on create (`uid1` writing `/users/uid1/qrPresets/p1` with `ownerId: "uid2"`).
6. Shadow field injection (`uid1` writing `/users/uid1` with extra `isAdmin: true`).
7. ID poisoning (`presetId` exceeding 128 chars or containing `/..` or spaces).
8. Timestamp forgery (`createdAt` set to client string or past timestamp instead of `request.time`).
9. Immutable field mutation (`ownerId` or `createdAt` altered during `update`).
10. Invalid enum/color poisoning (`provider: "malicious"` or `fgColor: "not-hex"`).
11. Resource exhaustion / oversized string (`payload` > 2048 chars or `address` > 300 chars).
12. Negative integer poisoning (`clicks: -5` or `qrGenerated: -1`).
