# EGO OLE? Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: Unmatched Firestore paths deny all reads and writes.
2. **Owner Integrity**: A vendor stall (`stalls/{stallId}`) can only be created, updated, or deleted when `ownerId == request.auth.uid` and `request.auth.token.email_verified == true`.
3. **Master Gate on Stall Items**: A `stall_items/{stallItemId}` document cannot exist without a valid parent `stalls/{stallId}` document whose `ownerId == request.auth.uid`.
4. **Private User Isolation**: `users/{userId}` and `users/{userId}/alerts/{alertId}` can only be read or written by `request.auth.uid == userId` (`allow list` on `/users` is strictly forbidden).
5. **Immutable Provenance & Timestamps**: `ownerId` and `createdAt` cannot be modified after creation (`createdAt == request.time` on create; `updatedAt == request.time` on create/update).
6. **Strict Schema & Bounded Arrays**: All strings have `.size()` ceilings, numeric prices must be `> 0` and `<= 100000000`, and arrays (`categories`, `availableDays`, `favorites`, `subscribedMarketDays`) are strictly size-bounded.
7. **Terminal Status Lock**: Once a document's `status` transitions to `'archived'`, subsequent non-admin updates are blocked.
8. **Admin Invite Isolation**: Only authenticated active Admins / Owner (`isAdmin()`) can list, create, revoke, or delete `admin_invites/{inviteId}`. Invited verified users (`isVerifiedUser()`) may only `get` or accept (`pending -> accepted`) their own invite matching `request.auth.token.email.lower()`. Accepting atomically writes their `admins/{adminEmailDocId}` record via `getAfter`.
9. **Phone Admin Role Integrity**: Buyers cannot self-assign `role: "admin"` on `users/{uid}` or `vendors/{vendorId}`. Only an active Admin/Owner (`isAdmin()` or `isAnyAdminId(addedBy)`) can atomically provision a Phone Admin across `users/{vnd_<phone>}`, `vendors/{vnd_<phone>}`, and `vendor_auth/{vnd_<phone>}` via `existsAfter`.

## 2. Dirty Dozen Attack Payloads (Must All Return PERMISSION_DENIED)
1. **Identity Spoofing on Stall Create**: Authenticated user `alice` submits `ownerId: "bob"` on `stalls/stall_1`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create a `stalls` or `prices` document.
3. **Ghost Shadow Field**: Vendor submits `isOfficialVerified: true` alongside valid stall fields.
4. **Orphaned Stall Item**: Vendor attempts to create `stall_items/item_1` referencing a non-existent `stallId: "ghost_stall"`.
5. **Cross-Tenant Stall Item Hijack**: Vendor `alice` attempts to add a `stall_items` doc referencing `bob`'s existing stall `stall_bob`.
6. **Negative / Zero Price Poisoning**: Vendor attempts to post `price: -500` or `price: 0` on `prices` or `stall_items`.
7. **1MB Resource Poisoning ID**: Attacker attempts `create` at `stalls/<2000-char-id>` or passes invalid characters in IDs.
8. **Cross-User Profile Read**: User `alice` attempts `get` on `users/bob`.
9. **User Collection Enumeration**: User `alice` attempts `list` on `/users`.
10. **Immutable Owner Tampering**: User attempts to `update` `ownerId` or `createdAt` on an existing `stall`.
11. **Backdated Timestamp Spoofing**: User submits `createdAt` set to a client-chosen past timestamp instead of `request.time`.
12. **Unbounded Array Flood**: User submits 100 entries in `favorites` or `categories`.
13. **Admin Invite Unauthorized Create/List/Read**: Unauthenticated user or non-invited user attempts `create`, `list`, `get`, `update`, or `delete` on `admin_invites/{inviteId}`.
14. **Self-Assigned Admin Role Escalation**: A buyer or vendor attempts to write `role: "admin"` to their own `users/{uid}` profile or update `role: "admin"` on `vendors/{vendorId}` without an active Admin reference.
