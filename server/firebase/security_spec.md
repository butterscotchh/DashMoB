# Security Specification & RBAC Invariants

## 1. Data & RBAC Invariants
1. **Strict Two-Role RBAC (`admin` vs `staff`) Without Public Admin Signup**:
   - Roles are stored in `/users/{uid}.role` (`'staff' | 'admin'`) and `/admins/{uid}`.
   - Public registration (`Daftar Staff`) can ONLY create `role: 'staff'`; self-service Admin signup is completely disabled.
   - Only the console-provisioned Admin (`admin.tempo2@bsi-tempo2.local`), verified owner email (`abthalakbar@gmail.com`), or existing admins listed in `/admins/{uid}` satisfy `isAdmin()`.
2. **Login & Activity Log Isolation (`/activity_logs`)**:
   - Only `isAdmin()` may read or list logs belonging to other users (`allow list: if isAdmin() || (isSignedIn() && existing().ownerId == request.auth.uid)`).
   - `staff` users are mathematically prevented by Firestore rules from listing or reading any other user's login/activity logs.
   - `activity_logs` are append-only (`allow update: if false`), and `staff` cannot spoof `role: 'admin'` when writing log entries.
3. **Branch KPI Data Sharing (`/dpk_data`, `/tabungan_data`, `/pby_data`, `/kol2_data`, `/npf_data`)**:
   - Active branch members (`is_active == true && branch_code == 'KCP-TEMPO-001'`) and admins can read, create, update, and replace/reset branch reports (`branch_id == 'KCP-TEMPO-001'`).
   - Deactivated users (`is_active == false`) synchronously lose all read/write access.
4. **No-Spoof Admin Email Guard**:
   - External Gmail admin check (`abthalakbar@gmail.com`) requires `request.auth.token.email_verified == true`.
5. **Strict Schema & Timestamp Integrity**:
   - Every write enforces `hasAll` + `hasOnly` + `affectedKeys().hasOnly(...)` and `request.time` on `createdAt`/`updatedAt`.

## 2. Dirty Dozen Payloads (Must Return `PERMISSION_DENIED`)
1. Staff creating `/users/{uid}` with `role: 'admin'`.
2. Staff updating own `/users/{uid}` to escalate `role: 'admin'` or change `is_active: false -> true`.
3. Staff reading another user's `/users/{otherUid}` PII profile.
4. Staff listing `/activity_logs` without `ownerId == request.auth.uid` (attempting to view all users' login logs).
5. Staff creating `/activity_logs` with `role: 'admin'` or `ownerId != request.auth.uid`.
6. Any user updating or mutating an existing `/activity_logs/{id}` document (`allow update: if false`).
7. Unverified email spoofing `abthalakbar@gmail.com` (`email_verified: false`) attempting admin actions.
8. Non-admin creating `/admins/{uid}` directly.
9. Deactivated user (`is_active: false`) attempting to read or write `/dpk_data`.
10. Cross-branch write (`branch_id: 'KCP-OTHER'`) into `/dpk_data`.
11. Shadow update injecting ghost field `isVerified: true` into `/pby_data`.
12. Client-forged timestamp (`updatedAt != request.time`) or ID poisoning (`docId` > 128 chars or containing `/..`).
