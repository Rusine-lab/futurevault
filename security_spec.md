# FUTUREVAULT Security Specification

## 1. Data Invariants
1. **Strict Account Segregation**: Only verified emails pre-registered in `administrators` (5 fixed slots) or `members` (45 fixed slots `M01`–`M45`), plus the bootstrapped Project Manager email (`sir0rusine0luc@gmail.com` with `email_verified == true`), can claim access.
2. **No Self-Assigned Roles**: Members cannot create or update documents in `administrators`, `admin_uids`, or change `accountType` in `users`.
3. **Exclusive Approval Authority**: Only the **Project Manager** can transition a `contribution_requests` document from `PENDING` to `APPROVED` or `REJECTED`. Assistant Project Manager, Secretary, Dean of Finance, and Financial Auditor have **read-only** financial access.
4. **No Duplicate Approvals**: `approved_contributions/{requestId}` uses the exact `requestId` as document ID, permits `create` only once when the matching `contribution_requests/{requestId}` transitions atomically to `APPROVED` (`getAfter`), and forbids all `update` and `delete`.
5. **Terminal State Locking**: Once a contribution request reaches `APPROVED` or `REJECTED`, no user—not even the Project Manager—can modify or delete it.
6. **Immutable Audit Trail**: `audit_logs` permits `create` only with `actorUid == request.auth.uid` and `createdAt == request.time`, and forbids all `update` and `delete`.
7. **PII Isolation & Query Enforcement**: Members can only read their own `members/{memberId}`, `contribution_requests`, `approved_contributions`, `monthly_summaries/{month}/member_statuses/{memberId}`, and `notifications`. Every `allow list` validates `resource.data` or role lookup directly inside rules.

## 2. Adversarial Test Matrix ("Dirty Dozen" Payloads)
1. **Self-Admin Escalation**: Member attempts to create `admin_uids/{ownUid}` with `role: "Project Manager"` -> `PERMISSION_DENIED` (no matching active slot email).
2. **Email Spoofing**: Unverified token (`email_verified: false`) claims `sir0rusine0luc@gmail.com` -> `PERMISSION_DENIED` (`isBootstrappedPM()` requires `email_verified == true`).
3. **Non-PM Approval**: `Dean of Finance` updates `contribution_requests/req_1` status to `APPROVED` -> `PERMISSION_DENIED` (only `isProjectManager()`).
4. **Double Approval Replay**: `Project Manager` creates duplicate `approved_contributions/req_1` -> `PERMISSION_DENIED` (`!exists` + `allow update: if false`).
5. **Orphaned Approval**: `Project Manager` creates `approved_contributions/fake_id` without approving matching request -> `PERMISSION_DENIED` (`getAfter` status check).
6. **Terminal State Tampering**: `Project Manager` edits `amountRwf` or reverts `status` on an `APPROVED` request -> `PERMISSION_DENIED` (`existing().status == 'PENDING'`).
7. **Shadow Field Injection**: Member adds `isApproved: true` or `role: "ADMIN"` while creating `contribution_requests/req_2` -> `PERMISSION_DENIED` (`hasOnly(...)` strict key check).
8. **Cross-Member Read / PII Scraping**: Member `M01` lists `members` without matching email or gets `members/M02` -> `PERMISSION_DENIED`.
9. **Spoofed Contribution Owner**: Member `M01` creates `contribution_requests/req_3` with `memberId: "M02"` -> `PERMISSION_DENIED` (`incoming().memberId == myMemberId()`).
10. **Audit Log Deletion / Rewrite**: `Financial Auditor` or `Project Manager` calls `update` or `delete` on `audit_logs/log_1` -> `PERMISSION_DENIED`.
11. **Member Balance Manipulation**: Member attempts to update `project_settings/current` `totalApprovedBalance` -> `PERMISSION_DENIED`.
12. **Resource Poisoning / Invalid ID**: Attacker injects 200-char ID or 100KB `description` string -> `PERMISSION_DENIED` (`isValidId` + `.size()` caps).

## 3. Red Team Audit Summary
- Checked Shadow Updates: All `create` rules enforce `keys().hasAll(...) && keys().hasOnly(...)`; all `update` rules enforce `isValid[Entity](incoming())` AND `diff(existing()).affectedKeys().hasOnly(...)`.
- Checked Email Spoofing: Every email comparison checks `request.auth.token.email_verified == true`.
- Checked PII Isolation: Member reads restricted to own `memberId` / `uid`; collective docs (`project_settings`, `monthly_summaries/{monthKey}`) contain aggregate numbers only.
- Checked List Queries: Zero blanket `allow list: if isSignedIn();` rules remain anywhere in `firestore.rules`.
- Checked Timestamps: Server timestamps (`request.time`) required on all `createdAt`, `updatedAt`, `reviewedAt`, and `approvedAt` fields.
