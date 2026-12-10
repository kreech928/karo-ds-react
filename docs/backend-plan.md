# Backend implementation plan

## Pending booking rules update — 2026-11-30

Status: agreed, not implemented. This section supersedes the shared booking-limit
and registration/payment rules below where they conflict. Runtime behavior has
not been changed as part of recording this decision.

| Rule | Full B course | Supplementary lessons |
| --- | --- | --- |
| Lesson duration | 1–2 whole hours | 1–4 whole hours |
| Future/unsettled reserved hours | Maximum 10 h, within purchased balance | No aggregate reserved-hours limit |
| Daily booking | One continuous lesson | One continuous lesson, maximum 4 h |
| Booking activation | Verified email and confirmed full payment or first installment | Verified email; no prepaid hours required |
| Payment | Bank transfer, one payment or three installments | Paid in the vehicle; attendance and payment recorded separately |
| Discounts | Time-limited fixed-amount coupon; installments based on discounted total | No discounts |
| Booking confirmation | Instructor configuration | Explicit instructor approval |

Both paths support self-registration, 30-minute start increments and the normal
30-day booking horizon. Existing resource, availability and cancellation checks
remain applicable. The supplementary calendar must support selecting up to 4 h
instead of its current 2 h cap. Update API validation, prepaid-balance checks,
booking-budget calculations, UI labels/calendar selection and relevant tests by
course type. Preserve existing bookings and audit/ledger history.

## Agreed business rules

- Roles contain explicit permissions, scoped to own records or all school records. Resource management, payment confirmation, course completion and role administration are independent permissions.
- Registration selects full B course (30h) or supplementary lessons (chosen hours). Public registration waits for verified email and payment confirmation. Staff invitations set a password via a one-use link.
- Student future/unsettled booking budget is 10h, within purchased balance; one continuous lesson per Warsaw start date, 1–4 whole elapsed hours. Pending and confirmed bookings reserve the budget. Settlement releases it.
- Standard booking window: 30 minutes to 30 days ahead, lessons within 06:00–23:00. Manual administrator-approved exceptions can include overnight slots; resource conflicts are never overridden. Instructor manual entries obey ordinary limits; administrator exceptions require a reason.
- Instructors submit availability, including recurring schedules in a later milestone. Admin approves/edits/rejects it, or enables per-instructor auto-approval. Instructor auto-accept of student bookings is independent.
- At 12h without acceptance, notify admin and student; booking remains pending. Pending bookings expire at start. This must run as a durable background task, not only when the UI opens.
- Start 06:00–12:00 inclusive: regular cancellation by 23:59 previous Warsaw day. Other starts: eight hours before start. Late cancellation directs student to instructor chat/phone.
- Emergency allowance is student-specific, normally one per course. Student may cancel at least one hour ahead; instructor may record a phone report later, including after start. Preserve who reported and when.
- Rescheduling: keep old booking valid; temporarily hold new resources for at most 12h and before the earlier start. Acceptance atomically switches slots; rejection/expiry releases only the proposal. Count the student's lesson budget once, not twice.
- Vehicle is assigned to instructor; bookings retain the actual vehicle used. Resource managers create WORD/service blocks. Replacement vehicle must be free. Departure location is chosen from the managed list. No automatic travel buffers.
- Instructor settles attended hours and charged absence in whole hours, including partial attendance. Unused uncharged hours return to balance. Charged absence consumes balance but retains its actual absence status. Corrections append ledger/audit records. Formal completion must not silently treat absence as actual driving.
- Full course payment: three installments, final rounding difference in third. Notify once at >=8h and >=18h unless paid. No automatic booking suspension. Admin applies/removes a reasoned block manually; it leaves chat/history/existing bookings available.
- Orders preserve price/discount for seven days. Admin manages fixed-amount expiring discounts with purchase scope and usage limits. Online payment integration is future work.
- Theory: external e-learning provider TBD; does not block initial driving bookings. Internal theory/practice exams have attempts, dates, result and examiner. State exam student submissions require staff confirmation. Authorized person marks full course complete after actual required hours and both internal exams. Supplementary lessons do not require PKK/exams.
- Text chat with read state; student selects instructor; admin can read and reply under their own identity.
- Email + in-app notifications initially; push/SMS later. Driving reminder 24h ahead or immediately upon late confirmation. Unsettled lesson reminder to instructor/admin one hour after end.
- External calendar is read-only view of confirmed lessons; instructor sees student name/contact/location. Feed access must be private and revocable.
- Admin attention queue: payments, availability, escalated bookings, unsettled lessons, vehicle conflicts.

## Milestones

1. **Implemented foundation:** schema/migrations, cookie sessions, bootstrap admin MFA, permission checks, staff provisioning, resources, basic availability approval, student reservations, normal cancellation, acceptance/rejection, hour ledger and settlement corrections; Docker and GitLab checks.
2. **Onboarding and real UI:** role-aware frontend, backend sessions, balance/availability browsing and the portal summary endpoint are implemented. Pending: verification/invitation/reset tokens, email delivery/outbox and worker, MFA enrollment/recovery for additional admins, account/profile/settings endpoints. Instructor auto-accept currently exists in the schema but has no settings endpoint yet.
3. **Full scheduling:** manual entries and exceptions, emergency quota, recurrence, editing/rejecting availability, durable expiry/escalation, reschedule holds and approvals. Extend constraints to include all proposed resource holds.
4. **School administration:** pricing, orders, discounts, installment records/reminders, exams, completion, attention queue, audit UI, data access/retention policy.
5. **Communication:** live chat/read state, private calendar feeds, notification preference settings; later push/SMS/payment/e-learning integrations.

## Before production

Exercise concurrent bookings and cancellation/settlement transitions against PostgreSQL; integration and HTTP authorization tests for all scopes; test restoring backups; configure HTTPS, SMTP, production cookies, durable workers, secret management and MFA recovery. Local Docker and database integration have not yet been exercised on the author's machine because Docker/PostgreSQL are unavailable. The CI configuration is prepared but has not been run on GitLab.
