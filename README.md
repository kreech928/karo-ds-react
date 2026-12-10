# Karo

React/Vite frontend and a NestJS/PostgreSQL backend, maintained in one repository.

## Appearance and language

The website and every portal view share theme and language selectors in the header. Theme defaults to the operating system's light/dark preference and follows changes while System is selected. Language defaults to the browser's preferred system language: Polish variants use Polish, English variants use English, and all other languages fall back to English. Select System language to resume automatic selection.

Manual choices are saved in browser local storage (`karo.preferences.v1`), persist after reload and synchronize across tabs on the same origin. If storage is unavailable, choices apply for the current page session. Switching settings preserves open forms and unsaved inputs. UI labels, dialogs, known API messages and date/currency formatting support Polish and English; user-entered names, comments and school details stay unchanged. Lesson dates and times continue to use `Europe/Warsaw` in both languages. English translations are maintained in `src/translations/en.json`; Polish source labels are the translation keys. No backend migration is required for these preferences.

Run `npm run test:ui` to check portal behavior and preference detection, switching, persistence, cross-tab synchronization and draft preservation.

## Student archive

Migration `202611110014_student_archive` adds archive metadata and an optional refund amount stored in integer cents. The student list defaults to current profiles; the Archive button requests `GET /students?archived=true`, retaining server-side search, filters and pagination. Archive rows show only name, email, phone, an Info button and an actions menu. Name, email and phone remain sortable. Info loads personal/contact/account/training/exam/hour/archive details on demand through `GET /students/:id/details`, requiring `users.manage` and returning `Cache-Control: no-store`. The authorized response decrypts PESEL; list/portal responses still exclude it. Password hashes and MFA secrets are never selected. Optional `archiveReason` filters the API list.

The profile edit dialog has an Archive button that opens a separate reason/comment/refund form without saving pending profile edits. Complete course appears in the actions menu only for full-course students with four confirmed passed exams and staff holding `course.complete`. The server additionally checks at least 30 actually attended hours, excluding charged absences. Completion records `COMPLETED`; manual archival supports withdrawal, non-payment or another reason.

Archival is transactional and audited. Confirmed lessons that have started must be settled first. Future pending/confirmed bookings are cancelled and old pending requests expire, each with an audit entry. Booking access is disabled, the user account is deactivated and all sessions are revoked. Archived profiles cannot be edited, have exams changed or have booking access reactivated. Migration `202611110015_inactive_student_bookings` also repairs previously archived accounts. Database triggers suspend booking access and revoke sessions whenever any management path deactivates a user, and prevent enabling booking access for inactive/archived profiles. Reactivating an account does not automatically restore booking access. Driving/hour history is preserved. Refund amounts are informational obligations, not executed payments or hour-ledger adjustments. Archived students can be restored from the actions menu for a new full course or supplementary lessons. Refund payment tracking is not implemented yet.

## Student restoration

Restoration uses `POST /students/:id/restore` with `{courseType,pkk?,hours,expectedBalance,bookingActive,comment}`. `GET /students/:id/restore` returns the previous balance for the dialog. Requires `users.manage`; replacing a nonzero balance or granting positive hours also requires `payments.confirm`. New full courses require PKK. The transaction activates the existing user without changing credentials or email verification, clears current archive metadata, resets the four exam flags, and records a new `trainingStartedAt`. Actual attendance/completion calculations count only bookings starting in this new period; all older bookings remain in history. Old balance is closed with a compensating ledger entry and the chosen new pool is credited separately. Stale balance submissions and already-active profiles are rejected. No cancelled bookings are reactivated.

`GET /students/:id/training-history` requires `users.manage` and returns archive/restore audit events. Restore events preserve the previous course type, PKK, exam flags, attended hours, balance, archive comment and refund obligation. The History of training action is available on both current and archived rows. Migration `202611110016_student_training_restart` adds the period boundary; existing profiles have a null boundary and retain their original attendance calculation until first restoration.

## Instructor availability planning

The Schedule view for instructors and staff includes the current Warsaw calendar month and the next three months. Instructors can select complete months (remaining days only), weeks within the displayed month, and individual days across all four months. A dialog applies shared start/end times to the selected dates. Normal working hours are 06:00–23:00 on the same day; this does not enable overnight manual lessons. Dates and times are interpreted in `Europe/Warsaw`, independently of the computer's time zone. The student's booking horizon remains 30 days.

Migration `202611200018_availability_plans` adds availability plans and append-only change requests. Creating, editing and removing availability produce requests. Until approval, an existing approved plan remains bookable. Approval publishes one interval per day; rejection preserves the current schedule. Retired intervals and change decisions remain in history. A plan can have only one pending change; version checks and serializable transactions reject stale or concurrent updates. Approval rejects overlapping approved availability and changes that would leave pending/confirmed lessons outside approved working hours. Resolve those bookings before changing the schedule.

Users with `availability.approve` can approve/reject requests and enable automatic approval separately for each instructor. Automatic approval applies to subsequent submissions, edits and removals, retains conflict validation and records an automatic decision. It does not retroactively approve pending requests. An authorized administrator's own submission is approved directly. Instructors can manage only their own plans; `calendar.all` permits managing other instructors. The list shows current dates/hours, a pending proposal, decision status and change history. Legacy intervals remain visible for compatibility; managed plan intervals cannot be approved through the legacy endpoint.

The list defaults to the current month, with previous/next month navigation. Each date is a separate table row, sorted by date and start time. The table scrolls within a viewport sized for at most 15 normal rows plus a sticky header; all matching entries remain reachable by scrolling. `GET /availability-plans/:instructorId?month=YYYY-MM` loads the selected month, including legacy intervals and pending changes that introduce dates in that month. Without `month`, the API retains the four-month planning window.

Row checkboxes and the table header select future/current days for the Edit and Remove toolbar actions. The confirmation dialog contains only those days. `POST /availability-plans/selected/edit` and `/selected/removal` accept `{items:[{planId,expectedVersion,expectedPendingId?,dates}],startTime?,endTime?}`. Legacy single-day intervals use `{availabilityId,expectedStatus,expectedVersion:0,dates}` instead. Up to 124 selected entries can be submitted atomically. Existing multi-day plans are separated into daily plans without changing published intervals, retaining source-plan/source-request links and historical decisions. Unselected dates retain their hours and approval state. A replaced pending proposal is recorded as withdrawn (`CANCELLED`), never as an administrator rejection. Selected dates get independent requests and preserve current availability until approval. Automatic acceptance still validates bookings; one conflict rolls back the entire selected operation. Stale versions or pending-request identifiers require refreshing. Past days and legacy intervals spanning multiple dates cannot be selected in this view.

Migration `202611200019_selected_availability_days` adds history provenance and the withdrawn request status. Apply it before starting the updated backend.

The column after availability status shows pending and confirmed lesson time capsules overlapping that day's working hours. Clicking a capsule or the calendar action expands a nested table with times, student name, phone and email; clicking a capsule highlights that lesson. The monthly availability response includes these bookings only for `calendar.all` or the instructor with `calendar.own`. Availability approval permission alone does not grant access to student contacts. Only name/email/phone are selected, and the response uses `Cache-Control: no-store`.

API: `GET /availability-plans/:instructorId`, `POST /availability-plans` with `{instructorId,dates,startTime,endTime}`, `PATCH /availability-plans/:id` with `{dates,startTime,endTime,expectedVersion}`, `POST /availability-plans/:id/removal` with `{expectedVersion}`, `POST /availability-plans/requests/:id/approve` or `/reject`, and `PATCH /availability-plans/instructors/:id/auto-approval` with `{enabled}`.

After applying migrations and rebuilding/restarting the backend, use `npm run db:check:availability` from `backend` for the focused PostgreSQL lifecycle/conflict check. It requires development mode and removes its own temporary fixtures. Frontend selection/dialog checks: `npx vitest run tests/availability.test.jsx`.

## Student and login test fixtures

To populate the named test instructor/student calendar, run `npm run db:seed:bookings` from `backend` in development mode. It targets only the generated `instruktor.test@example.test` and `kursant.test@example.test` accounts, confirms their fixture audit records and preserves account settings. It creates up to three future two-hour lessons on separate days using the booking services, respecting the 10-hour reservation limit and existing balances. It reuses available approved hours or adds test availability, assigns the dedicated test vehicle and creates a demonstration meeting point if needed. The first two new lessons are confirmed; the last remains pending when the instructor uses manual acceptance. Existing bookings are preserved; rerunning does not add more once three future active bookings for the pair exist. The entire operation is transactional. Use `npm run db:seed:bookings -- --inspect` for a read-only balance/reservation summary.

For two accounts that can actually sign in, run `npm run db:seed:accounts` from `backend` with `NODE_ENV=development`. It creates one active, verified Student account with 30 hours and booking access, and one active, verified Instructor account. It prints independently generated passwords once; passwords are stored only as hashes. No invitations are sent. Emails use the reserved `example.test` domain. Existing accounts and roles are preserved; if a fixture email is already used, a unique suffix is added. The script refuses MFA-required roles and verifies both logins, removing the verification sessions. Instructor vehicles and availability must be configured separately. This explicit development fixture is independent of normal email-verification onboarding.

The administrator student table displays 25 entries per page. Searching, combined filters and sorting run against the entire database. Search ignores case and Polish diacritics, supports multiple terms and phone numbers without formatting. Empty phone values and non-applicable exam statuses sort last. Each change resets the view to page one. Run `npm run db:check:student-pagination` from `backend` to validate pagination/search/filtering/sorting and repeated student restoration against PostgreSQL with 206 temporary students; all fixtures are rolled back. This check refuses production mode.

After applying migrations, run `npm run db:seed:students` from `backend` to add 12 synthetic students (8 full-course and 4 supplementary), with varied balances, account activity and reservation permissions. The script skips existing fixture email addresses and preserves existing records. Test emails use `karo.student.01@example.test` through `karo.student.12@example.test`; phone/address/PKK/PESEL data are synthetic. PESEL values are encrypted. These accounts are unverified with undisclosed random passwords and are intended for testing the administrator list, filters and profile/hour dialogs, not student login. No invitations or exam results are created. The script refuses to run with `NODE_ENV=production`.

## First-time setup on Windows — installation order

To run locally, choose either a native PostgreSQL installation on Windows or Docker. The steps below describe setup without Docker.

1. **Node.js 24 with npm** — install from [nodejs.org](https://nodejs.org/). npm is included. Reopen PowerShell after installation and check `node --version` and `npm.cmd --version`.
2. **PostgreSQL 17 for Windows x86-64** — download the installer through the [official PostgreSQL website](https://www.postgresql.org/download/windows/). Install PostgreSQL Server and Command Line Tools; pgAdmin is optional. Keep port `5432`, set a password for the `postgres` user, and store it securely. Stack Builder is not required.
3. **A TOTP-compatible authenticator app** — required for administrator login when MFA is enabled. Local development can temporarily bypass MFA as described below.
4. **Project dependencies** — install separately for the frontend and backend:

```powershell
cd D:\karo-ds-react
npm.cmd ci
cd backend
npm.cmd ci
```

Node.js and project dependencies were already installed on the original development computer. On a new computer, complete all steps above.

**Optional tools:** Git for working with the repository and GitLab; pgAdmin for managing the database through a graphical interface. Docker Desktop with Compose can replace the native PostgreSQL installation; see “Local backend with Docker”. Redis is not required by the current backend. A GitLab account is not needed to run locally.

### Configuration after installation

1. Create a PostgreSQL user named `karo` with your own password and an empty database named `karo` owned by that user. Use pgAdmin or SQL Shell. Example SQL (replace the password):

```sql
CREATE ROLE karo WITH LOGIN PASSWORD 'YOUR_OWN_PASSWORD';
CREATE DATABASE karo OWNER karo;
```

2. In `backend`, copy `.env.example` to `.env` if `.env` does not already exist. Set `DATABASE_URL` with the database user's password, `APP_ORIGIN=http://localhost:5173`, and `AUTH_ENCRYPTION_KEY`. Percent-encode special characters in the password when including it in the connection URL.
3. Generate a key with the following command and save the output as `AUTH_ENCRYPTION_KEY` in `backend/.env`:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

4. Run migrations and build the application from `backend`:

```powershell
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run build
```

5. Create the first administrator using the “First administrator” section and add the generated TOTP enrollment URI to your authenticator app.
6. Start the backend and frontend in two separate terminals:

```powershell
# Terminal 1 — backend
cd D:\karo-ds-react\backend
npm.cmd start
```

```powershell
# Terminal 2 — frontend
cd D:\karo-ds-react
npm.cmd run dev
```

Frontend: [http://localhost:5173](http://localhost:5173). API health check: [http://localhost:3000/api/health](http://localhost:3000/api/health). Sign in with a real backend account; when MFA is enabled, administrators enter their TOTP code in a second step. Use exactly the address configured as APP_ORIGIN (normally http://localhost:5173).

After updating the backend, stop its previous process with Ctrl+C, run npm run db:migrate and npm run build from backend, then npm start again. Resource archival requires migration 202611100004_vehicle_archive; vehicle fault reporting requires 202611100005_vehicle_faults.

Backend build and development commands generate Prisma Client automatically before compiling or starting TypeScript. Reinstalling dependencies can remove the generated client; errors such as `@prisma/client has no exported member PrismaClient` or missing model properties on `Db` indicate that it needs to be regenerated. Run `npm run db:generate` explicitly if generation fails, resolve its reported error, then retry the build. Generating the client does not change database records or apply migrations.

## Current milestone

The frontend now uses real backend sessions and a redesigned role-aware portal. Students see balances, available slots, reservations, driving history and hour ledger entries. Instructors can submit availability, decide bookings and settle lessons. Authorized administrators can view students, activate/block reservations, credit hours, create vehicles/locations and assign vehicles. Empty databases show empty states rather than invented students or appointments.

In Students, the plus button opens manual student creation: name, phone, email, birth date, PESEL, optional correspondence address, course type, initial whole-hour credit and reservation activation. Full courses require a 20-digit PKK; supplementary lessons do not store PKK. The server validates the PESEL checksum and its agreement with the birth date. PESEL is encrypted with the existing AUTH_ENCRYPTION_KEY and excluded from list/portal responses and audit data. Migration 202611110012_student_details adds nullable fields to preserve existing profiles; new students must provide the required details. Full courses default to 30 hours for payment managers; supplementary lessons default to zero. Set zero to grant hours later. Creation requires `users.manage`; positive initial credits also require `payments.confirm`. Account, profile, credit and audit are saved atomically. Accounts receive an undisclosed random password and remain unverified; this action does not send an invitation or enable login. Reservation activation is separate from email verification. Legacy `POST /users` now accepts instructor provisioning only; use `POST /students` for students.

The public landing page still contains an illustrative panel preview and a demonstration contact form. Text chat and contact delivery are not connected yet.

The backend implements the first foundation: server sessions, admin TOTP, permission checks, custom roles, staff account provisioning, student activation/blocking, append-only hour credits and corrections, vehicles and locations, approved availability, student booking, staff acceptance/rejection, regular cancellation and partial settlement.

Not yet implemented: public registration and email verification/invitations, password reset, full staff onboarding, emergency cancellations, manual booking overrides, proposed reschedules, recurring availability, payment orders/rates/discounts, exams, chat, notification delivery, background worker, external calendar feeds. Created staff/student accounts remain unverified until the onboarding milestone; there is deliberately no endpoint that bypasses email verification. The first administrator is provisioned using the local CLI. Student/instructor UI behavior is tested with fixtures; full onboarding and live end-to-end booking tests remain outstanding.

## Requirements

- Node.js 24 and npm.
- PostgreSQL 17, or Docker with Compose.
- No GitLab account or deployment is required to run locally.

## Frontend

```powershell
npm ci
npm run dev
```

Vite proxies `/api` to `http://localhost:3000`. The signed-in portal reads and writes through the API; the landing-page illustration is a static preview.

## Local backend with Docker

1. Copy `.env.example` to `.env` and set `POSTGRES_PASSWORD` and `AUTH_ENCRYPTION_KEY`.
2. Generate a fresh encryption key with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
3. Use a URL-safe database password (or percent-encode it in the connection URL).
4. Start the database and API:

```powershell
docker compose up --build -d
```

API health: `http://localhost:3000/api/health`.

Compose is a local development configuration: localhost ports and development cookies. Production requires HTTPS, `NODE_ENV=production`, the actual `APP_ORIGIN`, backups and a separate migration step before API rollout. Do not publish this configuration as-is.

## Backend without Docker

Create an empty PostgreSQL database, then:

```powershell
cd backend
npm ci
Copy-Item .env.example .env
# Edit .env: database URL, application origin and encryption key.
npm run db:generate
npm run db:migrate
npm run build
npm start
```

The migration installs `btree_gist`; the migration database user must be allowed to install that extension. Never use `prisma db push` in place of migrations: it would omit the SQL booking constraints.

## First administrator

In `backend/.env`, set a unique `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` of at least 12 characters. Run from `backend`:

```powershell
npm run admin:create
```

The CLI only runs against an empty user table. It creates the administrator and default instructor role, then prints a private TOTP enrollment URI for an authenticator. Remove `ADMIN_PASSWORD` from the environment after bootstrap. Keep the encryption key securely backed up separately from the database; changing it prevents existing TOTP secrets from being decrypted. MFA recovery and rotation are a later milestone.

For Docker use `docker compose exec -e ADMIN_EMAIL -e ADMIN_PASSWORD api npm run admin:create` after defining those variables in your terminal. Do not put passwords in command-line arguments or commit `.env`.

## Development MFA and two-step login

The local `backend/.env` and its example enable a temporary development bypass:

```env
NODE_ENV=development
DEV_DISABLE_MFA=true
```

This skips only MFA; password validation, account activation and email verification still apply. To restore MFA, set `DEV_DISABLE_MFA=false` and restart the backend. Sessions created through the bypass are not MFA-verified, so accounts requiring MFA must log in again after the bypass is disabled. The bypass works only with `NODE_ENV=development`. Production startup refuses `DEV_DISABLE_MFA=true`.

When MFA is required, the login form first requests email and password, then switches to a separate authenticator-code form. The first request does not create a session. The browser receives a short-lived HTTP-only challenge cookie; the second request sends only the six-digit code, without resending the password. Challenges expire after five minutes, allow five attempts and can be completed only once. Successfully used TOTP codes cannot be reused. Returning to the first step clears the password field.

Apply migration `202611110017_mfa_challenges` before starting the updated backend. From `backend`, run `npm run db:check:auth` to check the two stages, attempt limit, concurrent completion, development bypass and account deactivation against PostgreSQL. This development-only check creates a temporary account and role and removes them afterwards.

## API conventions

All routes are under `/api`. Write requests must send `Origin` matching `APP_ORIGIN`; session cookies are HTTP-only and the client sends credentials. Dates must include an explicit timezone, for example `2026-11-20T10:00:00+01:00`.

| Route | Purpose |
| --- | --- |
| `POST /auth/login` | `{email,password}`; returns the user and session cookie, or `{mfaRequired:true}` and an HTTP-only challenge cookie |
| `POST /auth/mfa` | `{code}` with the challenge cookie; completes MFA and creates the session |
| `GET /auth/me`, `POST /auth/logout` | Current identity/permissions and logout |
| `GET/POST /roles`, `POST /users/:id/roles` | Role creation and assignment |
| `POST /users` | Instructor account provisioning |
| `GET /students` | Server-side paginated student list: returns `{items,total,schoolTotal,page,pageSize,pages}`. Query: `page` (default 1), `pageSize` (25/50/100, default 25), `search`, `course`, `active`, `booking`, `sort`, `direction` and individual exam fields (`true`/`false`/`na`). Requires `users.manage`. |
| `POST /students/:id/archive` | `{reason,comment,refundAmountCents?}`. Reasons: `COMPLETED`, `WITHDRAWN`, `NON_PAYMENT`, `OTHER`. Requires `users.manage`; completion additionally requires `course.complete`, and a positive refund amount requires `payments.confirm`. |
| `POST /students` | Create a student profile and unverified user account with the Kursant role; optional initial hours require `payments.confirm` |
| `PATCH /students/:id` | Edit personal/contact/training details; requires `users.manage`. Omitted PESEL preserves the encrypted value; email changes revoke sessions and clear verification. Hour balances and reservation activation are managed separately. |
| `PATCH /students/:id/exams` | `internalTheoryPassed` (WT), `internalPracticePassed` (WP), `stateTheoryPassed` (PT), `statePracticePassed` (PP). Requires `users.manage` and a full-course profile. Boolean fields default to false; omitted fields are preserved. The separate Exams dialog sends only changed flags; changes retain before/after values in audit records. Click a table exam indicator or choose Exams from the actions menu. |
| `POST /students/:id/activation` | `{active,reason}`; block or activate bookings |
| `POST /students/:id/hours` | `{hours,reason}`; record a credit |
| `GET /students/:id/hours` | Current remaining balance and reserved hours; requires `payments.confirm` |
| `POST /students/:id/hours/total` | `{hours,expectedBalance,reason}`; set remaining balance using an append-only correction; rejects stale balances and totals below reserved hours |
| `GET /resources` | Vehicles, active locations and instructors |
| `POST /vehicles`, `POST /locations` | Resource creation |
| `PATCH /vehicles/:id`, `PATCH /locations/:id` | Edit resource details; requires resources.manage |
| `DELETE /vehicles/:id`, `DELETE /locations/:id` | Archive a resource without deleting driving history; blocked while pending/confirmed bookings are ongoing or upcoming |
| `POST /vehicles/:id/faults` | Report a fault with start, optional end and comment; requires resources.manage |
| `POST /vehicles/:id/faults/:faultId/close` | Close a fault and release its booking restriction; requires resources.manage |
| `POST /instructor-profiles/:id/vehicles` | `{vehicleIds: [...]}`; replace assigned vehicles; requires resources.manage |
| `POST /vehicle-blocks` | `{vehicleId,start,end,reason}` |
| `POST /availability` | `{instructorId,start,end}` |
| `POST /availability/:id/approve` | Approve availability |
| `GET/POST /bookings` | Own/scoped list; create `{instructorId,locationId,start,end}` |
| `POST /bookings/:id/accept`, `/reject`, `/cancel` | Booking decisions |
| `POST /bookings/:id/settle` | `{attended,chargedAbsence,reason}`; also corrections |

Missing onboarding/settings endpoints are documented in `docs/backend-plan.md`. Do not expose the API to production before those flows and integration/security tests are complete.

Resource updates and archival are audited. Archiving a vehicle clears its current instructor assignments and removes it from new-booking choices. Existing historical bookings retain their resource relations. Editing a resource changes the details displayed for its linked bookings; the audit retains the previous values. Database-backed race tests remain part of the separate integration suite.

Use the wrench icon next to a vehicle to report a fault. Date inputs use the computer's timezone and are sent as absolute timestamps; the portal displays dates in Europe/Warsaw. Without an end date the restriction lasts until the report is closed. Future reports appear as scheduled unavailability. Faults prevent overlapping new reservations and acceptance of pending reservations. Existing bookings are preserved and the portal flags collisions for school staff/student follow-up. Closing a report releases only that restriction; other vehicle blocks remain effective. Fault comments are visible to resource managers, not included in students' occupancy data. Reports and closure actions are audited; closed/elapsed reports remain in the database but are omitted from the active-resource list.

## Verification

### School contact details

The final section in School resources stores company/school name, phone, email, physical or correspondence address, NIP, REGON, website, contact hours and additional contact information. The pencil icon opens a dialog. All fields are optional and can be cleared. NIP and REGON validation checks digit length, not checksum. Website URLs require http:// or https://.

GET /api/school-contact returns the public contact details used by the landing page. PATCH /api/school-contact requires an authenticated session and resources.manage, and records the changed field names in the audit history. Values are stored as a single SchoolContact record; migration 202611110011_school_contact creates the table. Saving from the portal refreshes the public contact section; no placeholder phone or email is used when data has not been configured. The contact message submission workflow remains a demonstration and is separate from these contact details.

### Instructor profiles

Instructor–vehicle assignments are many-to-many. The car icon next to an instructor opens a multi-select dialog for active vehicles; clearing all choices removes assignments. Vehicle rows show assigned instructors. Migration 202611100009_instructor_vehicles copies legacy assignments into InstructorVehicle. The legacy Instructor.vehicleId column is retained only for migration compatibility and is not used for new bookings. New reservations automatically choose a free assigned vehicle, checking instructor/student conflicts and vehicle bookings, blocks and faults. Existing reservations retain their recorded vehicle after assignment changes. POST /api/instructor-profiles/:id/vehicles accepts {vehicleIds:[...]} and requires resources.manage. Assignment changes and archival cleanup are transactional and audited.

Resource managers can add, edit and archive instructors from School resources. Profiles contain given names, family names, birth date, phone, email, instructor number and license expiry. Multiple names are stored as entered. Email and instructor number must be unique. Birth dates must be between 1940-01-01 and the current Europe/Warsaw date, inclusive; the browser and backend enforce this range. Existing instructors can initially have incomplete profiles; editing requires all fields.

Migration 202611100007_instructor_profiles adds nullable profile columns. Migration 202611110010_remove_instructor_pesel permanently removes the instructor PESEL column and its stored values; PESEL is no longer collected or returned by the application. AUTH_ENCRYPTION_KEY is still required for MFA and must be retained. List responses omit birth date; an authorized detail request returns it for editing with Cache-Control: no-store. Audit records capture actor/action/field names without duplicating personal details.

POST/GET /api/instructor-profiles and GET/PATCH/DELETE /api/instructor-profiles/:id require resources.manage. Creating/archiving login accounts and changing account activity also require users.manage. Optional roleIds require roles.manage; the mandatory Instruktor role is always retained, and MFA-requiring roles cannot be granted before MFA is configured. Editing roles revokes current sessions.

The dialog supports accountActive and role selection, and the list displays the linked account's activity, verification and roles. POST /api/instructor-profiles/:id/account accepts {active,reason}; deactivation revokes sessions but preserves the profile and existing bookings. Reactivation does not bypass email verification. Archived profiles have archivedAt and cannot be reactivated through this endpoint. Migration 202611100008_instructor_account_state preserves earlier archives by consulting existing archive audit events.

New profiles create unverified instructor accounts with a randomly generated, undisclosed password; invitation/password setup delivery is not implemented yet. Editing email clears verification and revokes sessions. Archival deactivates the account, revokes sessions, clears the current vehicle assignment and rejects future availability, but preserves driving history. Ongoing/upcoming active bookings and self-archival block the operation.

Vehicles have optional date-only fields: inspectionDue (inspection valid until), insuranceDue (insurance valid until), and servicePlannedOn (planned service date), stored as YYYY-MM-DD without a timezone. They are editable in the resource forms; clearing a date sends null. Migration 202611100006_vehicle_dates adds these fields without changing existing vehicles. These dates are informational; vehicle faults and explicit resource blocks control booking availability.

```powershell
npm run api:build
npm test
npm run test:ui
npm run build
```

Unit tests run without a database. Integration tests run only with `RUN_DB_TESTS=1` against a **dedicated disposable test database** after migrations. They create test records and never clear existing data. GitLab CI is configured with an isolated PostgreSQL service and enables these tests.

## Public website SEO

`npm run build` writes the prerendered Polish landing page and `robots.txt` to
`dist/`. The login and student portal load separately when opened. Contact
details come from the School resources panel via `GET /api/school-contact`.

Set `SITE_URL` to the verified public HTTPS origin (without a path) in the build
environment or the root `.env.production`. The build uses it for the homepage
canonical, social preview URLs, structured data and `sitemap.xml`. Serve
`dist/` at the origin root, redirect alternate hosts to the primary host, and
return HTTP 404 for nonexistent pages. After publishing, submit `/sitemap.xml`
in Google Search Console and use URL Inspection to verify the homepage.
Use the same verified name and contact details on the site and in Google
Business Profile.

## GitLab

`.gitlab-ci.yml` checks frontend/backend and runs database tests. A manual job builds and pushes an API Docker image on the default branch. The image job needs a GitLab runner configured for Docker-in-Docker. Deployment to your VPS is not configured until the repository and server are supplied. No code has been uploaded or deployed by this change.


### Staff lesson actions

Instructors can manage their own lessons with `calendar.own` and settle them with
`settlement.own`. Administrators use `calendar.all` and `settlement.all`. The four
actions appear on booking cards and as icons in the availability booking details:

After a confirmed lesson's scheduled end, the server settles it as fully attended
on its next automatic check. Checks run at startup and every 30 seconds. This also
picks up previously unprocessed confirmed lessons. Staff can correct the result
from lesson history, with changes recorded in the ledger and audit trail.

- **Lesson completed**: available after the scheduled end; immediately settles all
  assigned hours without opening a dialog. A reason is recorded automatically.
- **Lesson partially completed**: enter whole attended hours (1 up to the assigned
  lesson hours). Remaining hours return to the student balance by default. An
  optional checkbox charges all remaining hours as absence; submitting with that
  checkbox requires a second confirmation. Cancelling that confirmation saves
  nothing. Partial settlement also records its reason automatically.
- **Lesson did not take place**: available after the scheduled end; defaults to no
  charge, with optional partial or full charged absence.
- **Cancel lesson**: releases the slot and reservation allowance without debiting
  course hours. Confirmed lessons that have started must be settled instead.
- **Edit lesson**: updates future pending bookings directly. For confirmed lessons,
  creates a proposal for the student to accept or reject in their panel. The original
  slot remains reserved until acceptance; the proposed slot is not held. The system
  rechecks availability, vehicle conflicts and the student's hours when accepting.
  Proposals expire when either the original or proposed lesson starts.

Every staff action requires a reason. Settlement corrections append compensating
hour entries and retain audit history. Version checks prevent stale dialogs from
overwriting a later change. Apply migration `202611200020_staff_lesson_actions`
with `npm run db:migrate` in `backend`, then restart the backend. Proposal visibility
is provided in the application; this change does not add email delivery.

Focused verification: `npm run db:check:lessons` in `backend` (development only,
synthetic data in a transaction that is always rolled back), and
`npx vitest run tests/booking-actions.test.jsx tests/availability.test.jsx` in the
project root.


### Local network access

Run the frontend with `npm run dev -- --host 0.0.0.0 --port 5173 --strictPort`.
Set `APP_ORIGIN` in `backend/.env` to the computer's actual LAN URL, for example
`http://192.168.100.6:5173`. To also use the application on the host computer,
set `APP_ADDITIONAL_ORIGINS=http://localhost:5173,http://127.0.0.1:5173`.
Restart the backend after changing these settings. All allowed origins are exact
matches, including scheme and port; they apply to CORS, login and write requests.
Allow inbound TCP 5173 for private networks in Windows Firewall. The frontend
proxies API calls, so the database and API do not need inbound firewall rules.
Devices must be on the same LAN; use the actual address reported by `ipconfig`.
Logout revokes the current session and clears its cookies even if the session has
expired, the account has been deactivated or MFA settings have changed.


### Mobile portal and lesson tables

The signed-in portal uses bottom navigation below 760 px, with account/logout
controls in the header menu. Dialogs open as bottom sheets, form controls use
larger text, and actions have touch-sized targets. Wide data tables scroll within
their own container. Desktop navigation remains in the sidebar.
Active bookings and lesson history use the same compact table styles as students:
date, time range, hours, student (staff only), instructor, vehicle, starting location,
status and actions. The action button expands lesson details, including settlement,
cancellation, editing and pending reschedule decisions. The overview uses the same tables across account types, including administrator
and instructor accounts. Staff see three nearest lessons and five recent bookings. History retains its existing API limit of the latest 200 entries.

After successful settlement, ordinary lesson action buttons are replaced immediately
by **Edit settled lesson** for users with settlement permission. This opens a
correction dialog for partial attendance or absence, requires a reason, and uses
the latest booking version. Remaining hours return by default; charging remaining
hours after partial attendance still requires the checkbox and confirmation.
Corrections use the existing compensating ledger entries and audit history.


Student self-service reservations last **1 or 2 whole hours**, with start times
on a **30-minute grid** (e.g. 10:00 or 10:30). These are start-time increments,
not half-hour lesson durations. The API checks both constraints, and the student
slot picker exposes only eligible slots. The one-continuous-lesson-per-day rule,
10-hour reservation allowance, availability and vehicle checks remain in effect.
Existing records and staff-managed exceptions retain their previous duration rules.


### Student weekly booking calendar

The student Schedule view displays a Monday–Sunday calendar from 06:00 to 23:00,
with 30-minute start cells and previous/next week navigation within the current
30-day booking horizon. Select an instructor and starting location. Clicking an
available cell creates an unsaved one-hour draft; clicking its selected block
again extends it to two hours when available; a third click clears the draft.
Duration is selected only by clicking the calendar; there is no duration dropdown.
Moving drafts by dragging or arrow keys is
disabled; select another free cell to choose a different time. Half-hour rows use
alternating colors, and available starts use a distinct green fill. Available
cells contain no visible details until selected. The selection shows its time,
instructor and an available vehicle; the summary also includes the plate. The
vehicle list follows the API ordering and accounts for blocks and occupancy;
the backend makes the final vehicle assignment when saving.
Calendar day calculations use Warsaw dates, including across DST boundaries.

Drafts are saved only by **Book lesson**. Availability, vehicle occupancy, the
one-lesson-per-day rule and remaining hours are checked before selection and
again by the backend on submission. Already saved bookings are displayed as
read-only blocks; moving a draft does not reschedule an existing booking.
On narrow screens the calendar scrolls horizontally, with sticky weekday headers
and the time column. `tests/preview-student.html` provides an isolated visual QA
fixture with synthetic availability and all writes disabled.
Focused checks: `npx vitest run tests/student-week-calendar.test.jsx`.


Lesson history details show the latest settlement reason or staff cancellation
reason to the student and authorized staff. The API reads these from existing
audit entries, including corrections that did not change the hours balance.
Only reasons for bookings already visible to the caller are projected; raw audit
records, actor IDs and internal before/after data are not returned. No migration
or data backfill is needed.


### In-app notifications

The portal header contains a notification bell with an unread count and a paginated
inbox (30 items per page), individual read state and **Mark all as read**. Opening
the inbox does not mark items read. Selecting an item marks it read and opens the
Schedule or Lesson history. Unread state is stored per account in PostgreSQL.
The client refreshes every 30 seconds while visible, on returning to the tab, when
opening the bell, and after portal changes. This is in-app polling, not email,
SMS, web push or a background delivery worker.

Pending work is reconciled from committed business state: availability requests
for `availability.approve`, pending bookings for `calendar.all` or the assigned
instructor with `calendar.own`, unsettled completed slots for settlement permission,
and rescheduling proposals for the affected student. Decisions resolve the task
notification and remove it from the unread count, while retaining its history.
Instructors also receive availability decisions. Booking confirmations, rejection,
cancellation, edits, settlements and reschedule decisions are derived from scoped
audit events; the actor does not receive their own informational change again.
Only bookings visible through the caller's student/instructor/permission scope are
used. No raw audit payloads or actor IDs are exposed in the inbox.

First refresh includes currently pending work and informational events from the
last 30 days (up to 300 latest events across 2,000 scoped bookings). Stable event
keys prevent duplicate notices and preserve read state. Existing notices persist
beyond this reconciliation window. Each inbox is reconciled when its user polls;
no external messages are sent.

Apply migration `202611270021_notifications` with `npm run db:migrate` in `backend`
and restart the backend. API: `GET /api/notifications?page=1`,
`POST /api/notifications/:id/read`, `POST /api/notifications/read-all`.
All endpoints require a session; writes require an allowed application origin.
The read routes always restrict writes to the current user's own notifications.
Focused checks: `npm run db:check:notifications` in `backend` (development-only,
all temporary writes rolled back) and `npx vitest run tests/notifications.test.jsx`.


### School resource tables

School resources use a shared `ResourceTable` for instructors, vehicles and starting
locations, arranged vertically at a consistent width. Contacts occupy separate
columns; action buttons stay visible in a sticky right-hand column while the table
scrolls horizontally on narrow screens. Loading and empty states are consistent.
Vehicle rows distinguish active faults, planned unavailability and available cars.
Closed/expired faults do not mark the vehicle unavailable.

Resource forms and vehicle dialogs are owned by `SchoolResources.jsx`; instructor
forms remain in `InstructorManager.jsx`. `Portal.jsx` composes the section and
re-exports existing resource helpers for compatibility. Assigned-instructor details
use a native modal outside the scroll container, avoiding clipped popovers.
Existing API calls, account permissions, self-deactivation protection, edit/archive
confirmation and resource forms remain in place. No backend migration is needed.
