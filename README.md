# EduBridge

EduBridge is a role-based academic collaboration web application for students and faculty guides. It brings project groups, shared tasks, documents, timetable availability, meetings, conference submissions, direct messages, announcements, and notifications into one workspace.

The frontend is built with React, TypeScript, Vite, and Tailwind CSS. Supabase provides authentication, PostgreSQL data access, database functions, row-level security (RLS), and file storage. Some older helpers still use browser `localStorage`; see [Persistence and known gaps](#persistence-and-known-gaps) before setting up a new database.

## Contents

- [Features](#features)
- [Technology](#technology)
- [Repository layout](#repository-layout)
- [Requirements](#requirements)
- [Run locally](#run-locally)
- [Environment configuration](#environment-configuration)
- [Supabase setup](#supabase-setup)
- [Database migrations](#database-migrations)
- [Main workflows](#main-workflows)
- [Security notes](#security-notes)
- [Scripts](#scripts)
- [Persistence and known gaps](#persistence-and-known-gaps)
- [Deployment](#deployment)
- [Contributing](#contributing)

## Features

### Student workspace

- Student dashboard with group and project activity.
- Create or join a project group and view group membership.
- Upload project documents to a group.
- View group tasks, deadlines, priorities, and completion status/history.
- Upload a timetable PDF, extract free periods, and compare availability with a faculty guide.
- Request a meeting and review its status, faculty reply, and meeting history.
- Record conference submissions, submission status, and uploaded paper versions.
- Message the faculty guide, read group announcements, and receive in-app notifications.

### Faculty workspace

- Faculty dashboard and overview for each guided group.
- Join and guide multiple groups using a group code.
- View group members, tasks, meetings, documents, and student conference submissions.
- Upload a timetable, publish availability, and view selected students' shared free periods.
- Schedule a meeting for a selected student or accept/reject a student's pending request.
- Create group tasks and announcements for selected groups or all guided groups.
- Message students and receive notifications for relevant events.

### Shared workflows

- Role-aware navigation for students and faculty.
- Group-level task and document context.
- In-app notifications for supported message, meeting, and announcement events.
- PDF timetable extraction with OCR fallback for image-based/scanned documents.
- Database validation for key operations such as shared availability, group membership, and meeting overlap.

## Technology

| Area | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, React DOM |
| Build and development server | Vite |
| Navigation | React Router |
| Styling | Tailwind CSS, PostCSS, Autoprefixer |
| Backend client | Supabase JavaScript client |
| Database | Supabase-hosted PostgreSQL, SQL functions, triggers, and RLS |
| File extraction | PDF.js/native PDF text extraction and Tesseract.js OCR fallback |
| Icons | Lucide React |

## Repository layout

```text
src/
  App.tsx                         App shell, auth/session, dashboards, and shared sections
  main.jsx                        React entry point
  index.css                       Global styles
  components/
    FacultyGroupsOverview.tsx     Faculty view of group activity and records
    TimetableUpload.tsx           Timetable PDF upload interface
    FeatureCard.tsx               Shared dashboard card
    MetricTile.tsx                Shared metric display
    SummaryCard.tsx               Shared summary card
  pages/
    BookingsPage.tsx              Student/faculty meeting scheduling and responses
    MessagesPage.tsx              Direct messages and conversation history
    ResearchPage.tsx              Conference submissions and paper versions
    SmartTimetable.tsx            Timetable, availability, and common free periods
  lib/
    supabase.ts                   Supabase client initialization
    pdfExtractor.ts               PDF text extraction and OCR fallback
    timetableParser.ts            Timetable grid and free-period parsing
    timetableAvailability.ts      Supabase timetable availability access
    timetableStorage.ts           Timetable PDF storage helpers
    timetable.ts                  Time interval and common-slot utilities
    store.ts                      Local/demo state helpers and fallback behavior
  data/
    seed.ts                       Sample application data
  types.ts                        Shared application and database types
supabase/
  migrations/                     SQL migrations for selected features and policies
```

Some features are still implemented inside `src/App.tsx`; the feature pages listed above contain the larger standalone flows.

## Requirements

- Node.js compatible with the Vite version in `package.json`.
- npm (or another compatible package manager).
- A Supabase project with the required Auth, database tables, policies, and Storage buckets configured.
- Git for version control.

## Run locally

1. Clone the repository and change into its directory:

   ```bash
   git clone <repository-url>
   cd Edubridge
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Configure the Supabase environment values as described below.

4. Start the Vite development server:

   ```bash
   npm run dev
   ```

5. Open the local URL printed by Vite, usually `http://localhost:5173`.

The client requires Supabase configuration during startup. If the URL or key is missing, `src/lib/supabase.ts` throws an error.

## Environment configuration

Create a local `.env` file from the example:

```bash
cp .env.example .env
```

Set the project URL and the browser-safe Supabase publishable/anon key:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
```

The Vite prefix `VITE_` makes a variable available in browser code. Use only the publishable/anon key here. **Never place a Supabase `service_role` key, database password, or other privileged secret in a `VITE_` variable or commit a populated `.env` file.** Keep deployment secrets in the hosting provider's environment-variable settings.

The checked-in `.env.example` also lists `VITE_SUPABASE_STORAGE_BUCKET`. Current upload code refers to named buckets directly, so confirm whether changing that example variable has any effect before relying on it.

## Supabase setup

### 1. Create/configure Auth and profiles

Create a Supabase project and configure the authentication options expected by the application. The app uses Supabase email/password sign-in and sign-up and loads role/profile details from `profiles`. Registration and role assignment must agree with the `profiles` table and its policies in the target project. Email confirmation behavior is controlled by the Supabase project's Auth settings.

### 2. Confirm base schema

Several migrations in this repository alter or query tables that must already exist, such as `profiles`, `edi_groups`, `group_members`, `bookings`, `announcements`, `conversations`, and `messages`. The repository does **not** contain a complete baseline `CREATE TABLE` migration for every table currently used by the deployed project.

Before applying feature migrations to a new Supabase project, inspect the existing project's schema and obtain or create a reviewed baseline migration for required tables, indexes, grants, and policies. Do not assume that applying only the migrations in this repository creates a complete, empty-project database.

### 3. Create Storage buckets and policies

The code uses named Supabase Storage buckets including:

- `group-documents` for project-group files.
- `research-submissions` for conference paper versions.
- `timetable-uploads` for timetable PDFs, as set in `src/lib/timetableStorage.ts`.

Buckets and `storage.objects` policies must match the current code and applied migrations. Private files should be accessed through authorized reads or signed URLs.

### 4. Apply migrations

Review and apply the SQL files in `supabase/migrations/` to the same Supabase project configured in `.env`. The migration list below summarizes their scope. Some rely on the base schema described above. For an existing database, compare each migration with the live schema first and avoid rerunning ad hoc SQL blindly.

### 5. Create test accounts and groups

Create one student and one faculty test account, complete their profiles with the correct roles, and create or join a group containing both accounts. Test each role separately. Group relationships determine which task, document, timetable, research, and meeting records should be available.

## Database migrations

| Migration | Purpose |
| --- | --- |
| [`20261129_teacher_group_join_codes.sql`](./supabase/migrations/20261129_teacher_group_join_codes.sql) | Adds group join codes and a faculty-only `join_edi_group_with_code` function. |
| [`20261129170000_persist_shared_timetable_availability.sql`](./supabase/migrations/20261129170000_persist_shared_timetable_availability.sql) | Adds `save_timetable_availability(jsonb)` and availability read access for connected group members. Both students' and faculty guides' saved availability use `student_availability`. |
| [`20261129180000_research_submission_tracker.sql`](./supabase/migrations/20261129180000_research_submission_tracker.sql) | Creates research submission and version records with associated row/storage access rules. |
| [`20261129190000_booking_reply_text.sql`](./supabase/migrations/20261129190000_booking_reply_text.sql) | Adds faculty response text and the `reply_to_meeting_request` function for pending booking decisions. |
| [`20261129200000_group_shared_tasks.sql`](./supabase/migrations/20261129200000_group_shared_tasks.sql) | Creates shared group tasks and group-member access policies. |
| [`20261130090000_group_creator_membership_policy.sql`](./supabase/migrations/20261130090000_group_creator_membership_policy.sql) | Adds a creator membership helper and policy. |
| [`20261130100000_announcement_group_notifications.sql`](./supabase/migrations/20261130100000_announcement_group_notifications.sql) | Adds notification support and functions/triggers for group announcements, faculty scheduling, messages, and meeting events. |
| [`20261130110000_faculty_documents_and_meeting_fixes.sql`](./supabase/migrations/20261130110000_faculty_documents_and_meeting_fixes.sql) | Adds faculty access for guided-group documents and contains later meeting notification/reply fixes. Verify this migration is committed and applied in each target environment before depending on it. |

Use the Supabase SQL Editor or a properly configured Supabase CLI workflow to apply migrations. The repository currently has migration files but no checked-in Supabase CLI project configuration, so automated migration commands may require additional setup.

### Manual SQL and migration drift

SQL shown in the Supabase dashboard is not automatically saved to this repository. In particular, group invitation trigger/RLS SQL has been shown as manually entered SQL and is not present in the migration directory listed above. Keep a reviewed copy in a migration if the feature should be reproducible in another environment.

Some tables visible in the live Supabase project may not be used by the current frontend, and some current tables' original creation SQL may not be tracked here. Validate actual usage and policies before deleting or changing any database object.

## Main workflows

### Timetable upload and common availability

1. The user uploads a timetable PDF.
2. `src/lib/pdfExtractor.ts` tries native PDF text extraction and uses OCR when the PDF is image-based or lacks usable text.
3. `src/lib/timetableParser.ts` uses weekday/time labels and positioned text to infer the timetable grid, identify occupied periods, and return free intervals.
4. The availability helper saves periods through the `save_timetable_availability` RPC and reads authorized rows from `student_availability`.
5. The timetable page compares a selected student's and guide's free periods to show overlapping intervals.

PDF parsing is layout-dependent. Unusual timetable formats or low-quality scans may need manual correction and should be included in testing.

### Meetings

- Students request meetings with their faculty guide. Requests are stored in `bookings` with a pending status.
- Faculty can schedule a meeting for a selected student through `schedule_meeting_as_guide` or respond to pending student requests through `reply_to_meeting_request`.
- Database functions validate roles, group relationships, time availability, dates, and conflicts. Notification triggers inform the other participant for supported events.

### Tasks and groups

- Tasks are group-scoped and include a title, description, due date, priority, and status.
- Students and faculty see the same group tasks; faculty can create tasks and review them in the group overview.
- Group membership connects students and guides to the groups they are allowed to access.

### Documents and research papers

- Document metadata is linked to a group; file content is stored in Supabase Storage.
- Conference submissions store paper/conference metadata and status. Uploaded versions are separate rows linked to the submission; file content is stored in the `research-submissions` bucket.
- Faculty views records through their guided groups, subject to database and storage permissions.

### Messages, announcements, and notifications

- Direct messages are associated with a conversation between a student and faculty member.
- Faculty announcements can target selected groups or all relevant groups.
- Database functions/triggers create in-app notification rows for supported messages, meeting events, and announcements. The notification center stores read state; it is not an email delivery service.

## Security notes

- Role-aware UI controls are for user experience; they are not a substitute for database authorization.
- Enable RLS for exposed tables and create policies for each intended read/write operation.
- Ensure RPC functions perform appropriate role and group-membership checks, especially when declared `SECURITY DEFINER`.
- Storage access is controlled separately through policies on `storage.objects`.
- Do not expose service-role credentials to the browser.
- Test both allowed and denied access with separate student, faculty, and unrelated-user accounts.
- The invitation trigger/policies entered manually in Supabase are not reproducible from this repository until captured in a migration.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server. |
| `npm run build` | Build the production frontend into `dist/`. |
| `npm run preview` | Preview the production build locally. |
| `npm run lint` | Run Oxlint on the project. |

## Persistence and known gaps

- Most current feature pages use Supabase directly, but `src/lib/store.ts` still has `localStorage` state and demo/fallback helpers. Check the relevant page's data path when investigating whether a feature is local-only or database-backed.
- The frontend expects a working Supabase project at startup; this is not a standalone offline demo unless the client initialization and feature usage are changed.
- `task_submissions` is referenced by `src/App.tsx`, but there is no table-creation migration for it in the current migration directory. Confirm its schema, policies, and row-creation flow in Supabase.
- `group_invitations` invitation helpers in `src/lib/store.ts` currently use local state. SQL trigger/policies visible in the Supabase project are separate unless the frontend has been changed to use that table.
- The repository does not include a complete initial schema migration for every current table. A fresh database may require a baseline schema and policies before feature migrations can run.
- Email confirmation, password recovery, and redirect URLs depend on Supabase Auth project settings and the deployed site's allowed redirect URLs.
- The frontend does not provide email or push notification delivery; its notification center is in-app.
- A full automated end-to-end or RLS policy test suite is not included in the current package scripts.
- Document approval/feedback and revision-history workflow is not represented by a complete tracked implementation in the current source and migrations.

## Deployment

The app is a Vite frontend and can be deployed to a static hosting platform. Configure the production build command as `npm run build` and the output directory as `dist`. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the deployment environment for the correct environment (preview or production).

After deployment, verify that:

1. The deployed frontend points to the intended Supabase project.
2. All required migrations, base tables, RLS policies, RPCs, triggers, and Storage bucket policies are present.
3. Supabase Auth redirect URLs include the deployed site's URL.
4. Student and faculty users can access only their permitted groups and records.
5. Timetable upload, meeting requests/replies, documents, research versions, announcements, and notifications work from the deployed URL.

Automatic deployments from Git pushes depend on the hosting provider's connected repository, branch, and build settings. A code push alone does not apply database migrations to Supabase.

## Contributing

1. Create a feature branch for your change.
2. Keep student and faculty versions of a shared workflow aligned.
3. Add database changes as reviewed, ordered migration files rather than undocumented SQL-editor-only changes.
4. Update this README when setup, schema, environment variables, or user-visible workflows change.
5. Before opening a pull request, run the relevant local checks and manually review the affected student and faculty flows.

See [`PROJECT_CONTRIBUTION_BREAKDOWN.md`](./PROJECT_CONTRIBUTION_BREAKDOWN.md) for the agreed ownership areas and [`PROJECT_VIVA_STUDY_GUIDE.md`](./PROJECT_VIVA_STUDY_GUIDE.md) for a code/table walkthrough.
