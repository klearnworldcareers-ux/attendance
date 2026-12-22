# Security Specification — K-Learn World Employee Attendance Portal

## 1. Data Invariants
1. Each authenticated employee owns `/users/{uid}` and `/users/{uid}/attendance/{dateStr}`. No employee may read, list, create, update, or delete another employee's profile or attendance records.
2. Admin privileges are strictly granted to the verified bootstrapped email (`jithendrachowdarygogineni55@gmail.com`) or users with a document in `/admins/{uid}` created exclusively by the bootstrapped admin.
3. Employees cannot self-assign admin status, modify their own `employeeCode`, `shiftStart`, `shiftEnd`, `active`, or `uid`, or overwrite attendance records marked with `source: 'admin'`.
4. Employees cannot self-approve leave/correction requests or self-mark approved leave (`SL`) or unexcused absence (`A`) directly on their attendance sheet.
5. Once a leave/correction request leaves `'pending'` (`'approved'` or `'rejected'`), non-admin users cannot edit or delete it.
6. All string fields enforce explicit max length limits, IDs match `^[a-zA-Z0-9_\-]+$`, timestamps match `request.time`, and all create/update rules enforce strict allowlists (`hasAll`/`hasOnly` on create, `affectedKeys().hasOnly(...)` on update).

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Cross-user attendance read**: Employee A reads `/users/{employeeB}/attendance/2026-12-21` → DENIED.
2. **Cross-user profile list**: Employee A queries `/users` collection → DENIED.
3. **Admin grant self-elevation**: Employee A creates `/admins/{employeeA}` → DENIED.
4. **Email spoofing**: Unverified token (`email_verified: false`) matching admin email attempts `/settings/policy` write → DENIED.
5. **Shadow field on profile create**: Employee creates `/users/{uid}` with extra field `isAdmin: true` → DENIED.
6. **Self-mark approved leave**: Employee creates `/users/{uid}/attendance/2026-12-21` with `status: 'SL'`, `source: 'self'` → DENIED.
7. **Overwrite admin-locked attendance**: Employee updates an attendance doc where `existing().source == 'admin'` → DENIED.
8. **Forge timestamp**: Employee creates attendance with client timestamp instead of `request.time` → DENIED.
9. **Leave self-approval**: Employee creates `/leaveRequests/{id}` with `status: 'approved'` → DENIED.
10. **Terminal state mutation**: Employee edits a leave request after `existing().status == 'approved'` → DENIED.
11. **Oversized ID poisoning**: Client creates `/leaveRequests/<200-char-string>` → DENIED.
12. **Blanket roster access**: Non-admin employee lists `/roster` containing staff emails → DENIED.
