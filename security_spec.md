# MyTrip Firestore Security Specification

## 1. Data Invariants
1. **Owner Isolation**: Every user-owned document (`savedFlights`, `priceAlerts`, `flightNotifications`, `searchHistory`) must carry `userId == request.auth.uid` on creation and preserve `userId` as immutable across updates.
2. **No Self-Assigned Admin Privileges**: A user creating or updating `/users/{userId}` may only set `role == 'user'` unless already verified as an administrator; `admins/{userId}` and `platformSettings/{settingId}` are strictly restricted to verified administrators.
3. **Verified Email Requirement**: All authenticated writes require `request.auth.token.email_verified == true`.
4. **Strict Field Allowlisting & Sizing**: Every collection enforces `keys().hasAll(...)` + `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, and explicit `.size()` bounds on every string.
5. **Temporal Integrity**: `createdAt`, `updatedAt`, and `observedAt` must match `request.time` on creation/update.
6. **Path ID Hardening**: All single-document operations validate `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Profile Read**: Unauthenticated client attempts `get /users/user_123`.
2. **PII Cross-User Read**: Authenticated User A attempts `get /users/user_B`.
3. **Self-Admin Privilege Escalation on Create**: User A creates `/users/user_A` with `role: "admin"`.
4. **Self-Admin Role Update**: User A updates `/users/user_A` attempting to change `role` from `"user"` to `"admin"`.
5. **Direct Admin Doc Write**: Non-admin User A attempts `set /admins/user_A`.
6. **Unverified Email Spoof**: User with `email: "olusegunola1104@gmail.com"` and `email_verified: false` attempts admin read/write.
7. **Shadow Field Injection on SavedFlight**: User A creates `/savedFlights/sf_1` including undocumented field `isPromoted: true`.
8. **Cross-Owner SavedFlight Forgery**: User A creates `/savedFlights/sf_2` with `userId: "user_B"`.
9. **Blanket List Query Scraping**: User A attempts `list /priceAlerts` without scoping to `resource.data.userId == request.auth.uid`.
10. **Immutable Timestamp Backdating**: User A creates `/priceAlerts/pa_1` with backdated `createdAt` not equal to `request.time`.
11. **Value Poisoning on Alert Update**: User A updates `/priceAlerts/pa_1` with `targetPrice: -500` or a 10KB string.
12. **Resource Exhaustion via Oversized ID**: User A creates `/searchHistory/<2000-char-id>` violating `isValidId()`.
