# Delta Worklog System — Claude Implementation Prompt

## 🧭 Project Overview

You are building **Delta Worklog**, a full-stack web application for logging work hours efficiently. The system solves the problem of users who forget to log work in real-time and must backfill multiple hours or days with minimal effort.

**Primary success metric:** A user must be able to fill 6 hours of lagging (backfilled) work logs in under 2 minutes.

---

## 🗂️ Tech Stack

| Layer | Technology |
|---|---|
| Backend | Laravel (latest stable) |
| Frontend | Next.js (latest stable, App Router) |
| Database | MariaDB |
| PDF Generation | DOMPDF (queued via Laravel Jobs) |
| Authentication | Laravel Sanctum (SPA auth) |

**Constraints:**
- No microservices — keep it monolithic
- Must run fast on low-spec machines
- Do not overengineer

---

## 📁 Project Structure

Build two separate directories:

```
/backend     → Laravel API
/frontend    → Next.js SPA
```

### Backend Entry Points
- REST API at `/api/`
- Laravel Scheduler for hourly tasks
- Laravel Queue for PDF jobs

### Frontend Entry Points
- `/dashboard` — main log view
- `/log/realtime` — real-time hourly logging
- `/log/lagging` — lagging report backfill
- `/reports` — report generation and export

---

## 🗄️ Database Schema

Create migrations for the following tables:

### `users`
```sql
id, name, email, password, timezone, created_at, updated_at
```

### `work_logs`
```sql
id
user_id (FK → users)
start_time (datetime)
end_time (datetime)
description (text)
category (enum: Dev, Meeting, Support, Design, Research, Admin, Other)
is_generated (boolean, default false)
source (enum: manual, auto, bulk)
created_at
updated_at
```

### `reports`
```sql
id
user_id (FK → users)
type (enum: daily, weekly)
date_start (date)
date_end (date)
summary (text, nullable)
pdf_path (string, nullable)
pdf_status (enum: pending, processing, ready, failed)
created_at
updated_at
```

### `attachments`
```sql
id
work_log_id (nullable, FK → work_logs)
report_id (nullable, FK → reports)
file_path (string)
file_name (string)
file_type (string)
created_at
updated_at
```

---

## ⚙️ Backend Implementation (Laravel)

### API Routes

Define all routes under `routes/api.php` with `auth:sanctum` middleware:

```
POST   /api/auth/login
POST   /api/auth/logout

GET    /api/logs                        → list logs (filter by date range)
POST   /api/logs                        → create single log
PUT    /api/logs/{id}                   → update log
DELETE /api/logs/{id}                   → delete log
POST   /api/logs/bulk                   → bulk create (lagging mode)
GET    /api/logs/missing                → return hours with no log entry

GET    /api/suggestions?q={query}       → return autocomplete suggestions
GET    /api/patterns                    → return most frequent activities

POST   /api/reports/generate            → queue report generation
GET    /api/reports/{id}/status         → check PDF status
GET    /api/reports/{id}/download       → download generated PDF

POST   /api/attachments                 → upload file
DELETE /api/attachments/{id}            → delete file
```

### Key Controllers

#### `WorkLogController`

- `index()`: Return logs for a given `date` or `start`/`end` range. Include gap analysis: compare logged hours against expected work hours (09:00–17:00) and flag missing slots.
- `bulkStore()`: Accept an array of log entries and save all in a single transaction. Return saved records.
- `missing()`: Return a list of time slots (hour-by-hour) within a date range that have no corresponding `work_log` entry.

#### `SuggestionController`

- `index()`: Accept query param `q`. Search `work_logs.description` for the authenticated user using `LIKE %q%`. Return top 5 distinct results ordered by frequency (`COUNT(*) DESC`).
- `patterns()`: Return the top 10 most frequently logged activities for the user grouped by `description` and `category`.

#### `ReportController`

- `generate()`: Validate input, create a `Report` record with `pdf_status = pending`, dispatch `GenerateReportJob` to the queue, return the report ID immediately (do NOT block the request).
- `status()`: Return the current `pdf_status` and `pdf_path` for a report.
- `download()`: Stream the PDF file from storage if `pdf_status = ready`.

### `GenerateReportJob` (Queued Job)

1. Load all `work_logs` for the user within the report's date range, eager-load `attachments`.
2. Auto-generate a summary: Group logs by category, count hours per category, produce a short paragraph summary.
3. Render a Blade view to HTML.
4. Use DOMPDF to convert to PDF and save to `storage/app/reports/{user_id}/{report_id}.pdf`.
5. Update `reports.pdf_status = ready` and `reports.pdf_path`.
6. On failure, set `pdf_status = failed`.

### PDF Blade Template (`resources/views/reports/pdf.blade.php`)

Structure the PDF with:
- Header: User name, report type, date range
- Hourly breakdown table: columns = Time, Activity, Category, Source (manual/generated)
- Summary section: auto-generated paragraph + hours per category
- Attachments section: list file names with thumbnails if image type

### Scheduler (`app/Console/Kernel.php`)

Register two scheduled tasks:

```php
// Hourly: detect missing logs and mark them
$schedule->job(new DetectMissingLogsJob)->hourly();

// Daily at 09:00: send reminder notification if previous day has gaps
$schedule->job(new SendLaggingReminderJob)->dailyAt('09:00');
```

### `DetectMissingLogsJob`

For each user, check yesterday's work_logs. If any expected hour (09:00–17:00) has no log entry, flag those hours in a cache key or a `notifications` table. This data is surfaced via the `/api/logs/missing` endpoint.

---

## 🖥️ Frontend Implementation (Next.js)

### Global Requirements

- Use **TypeScript** throughout
- Use **Tailwind CSS** for all styling
- Keyboard-first UX: every primary action must be accessible via keyboard shortcut
- No modal spam: prefer inline editing, drawers, or collapsible panels
- Use `SWR` or `React Query` for data fetching with optimistic updates

### State Management

Use React Context or Zustand for:
- Current user session
- Active date selection
- Unsaved bulk log entries (lagging mode draft state)

---

### Page: `/log/realtime` — Real-Time Log Entry

**Purpose:** Log current hour's work quickly.

**UI Requirements:**
- Auto-populate time range to the current hour (e.g., 14:00–15:00)
- Fields: Time Range (read-only, auto), Activity Description (text input, autofocus), Category (dropdown), Attach Proof (file input)
- Keyboard shortcut: `Ctrl+Enter` submits the form
- After submit: clear description field, keep category, increment time by 1 hour, refocus description

**Component: `<ActivityInput />`**
- Implement typeahead autocomplete by calling `/api/suggestions?q={input}` with 300ms debounce
- Render suggestions as a dropdown below the input (arrow keys to navigate, Enter to select)
- Display max 5 suggestions

---

### Page: `/log/lagging` — Lagging Report Mode

This is the **most critical page**. Design for maximum speed.

**Step 1: Time Range Selector**
- Date picker + Start Hour + End Hour (e.g., 2025-07-01, 09:00 → 15:00)
- On selection, calculate the number of hours in the range and display: "6 hours to fill"
- Button: "Generate Entries"

**Step 2: Smart Entry Generator**
- Single text input: "What did you work on during this period?"
- Example placeholder: "Fix API bug & testing"
- On submit, call `/api/logs/bulk` with auto-expanded entries:
  - Split the time range into 1-hour slots
  - Pre-populate each slot with the same description and a default category
  - Mark all as `is_generated: true`, `source: bulk`
- Load the generated entries into the **Editable Grid**

**Component: `<EditableGrid />`**

This is the core component of the lagging mode. Requirements:

- Render a table where each row = 1 hour
- Columns: Time (read-only), Activity Description (inline editable), Category (inline dropdown)
- **Inline editing:** Click any cell to edit. Tab to move to next cell. Enter to confirm and move to next row.
- **Row actions (keyboard):**
  - `Ctrl+D` on a row: duplicate the row's description and category to all rows below it
  - `Ctrl+Shift+C`: copy current row
  - `Ctrl+Shift+V`: paste into current row
- **Bulk category change:** Checkbox column on left. Select multiple rows, then use a floating action bar to set category for all selected.
- **Bottom of grid:** "Save All" button (`Ctrl+S`). On save, POST all rows to `/api/logs/bulk`.
- Optimistic UI: mark rows as saved visually before server confirms.

**Suggestion Panel (sidebar or below input)**
- Show top 5 frequent activities from `/api/patterns`
- Clicking a suggestion fills the summary input

---

### Page: `/reports` — Report Generation

- Date range picker (daily = single date, weekly = week selector)
- "Generate Report" button → POST to `/api/reports/generate`, receive report ID
- Poll `/api/reports/{id}/status` every 2 seconds until `pdf_status = ready`
- Show progress indicator during polling
- "Download PDF" button appears when ready
- List of past reports with status badges and download links

---

### Page: `/dashboard` — Overview

- Calendar heatmap showing days with complete vs. missing logs
- Today's log entries list
- "Missing Hours" alert banner if gaps detected (link to lagging mode with date pre-filled)
- Quick-add button for current hour

---

### Shared Components

#### `<HourGapBanner />`
- Fetches `/api/logs/missing?date=today` on mount
- If missing hours exist, renders: "You have X unlogged hours today. [Fill now →]"
- Link pre-fills lagging mode with today's date and missing time range

#### `<CategoryBadge />`
- Color-coded badge for each category
- Dev → blue, Meeting → yellow, Support → orange, Design → purple, Research → teal, Admin → gray

#### `<AttachmentUploader />`
- Drag-and-drop or click to upload
- Preview thumbnails for images
- File name list for documents
- Associates with a `work_log_id` or `report_id`

---

## 🔐 Authentication Flow

- Use Laravel Sanctum with cookie-based SPA authentication
- Next.js: store session in HTTP-only cookie (handled by Sanctum)
- Protect all API routes with `auth:sanctum`
- Frontend: redirect to `/login` if API returns 401
- Include CSRF token in all mutating requests (`X-XSRF-TOKEN` header)

---

## 📤 PDF Export Specification

The generated PDF must include:

1. **Header block:** User name, report type (Daily/Weekly), date range, generation timestamp
2. **Hourly breakdown table:**
   - Columns: Time, Description, Category, Source
   - Striped rows for readability
   - Generated entries visually distinguished (italic or badge)
3. **Summary block:**
   - Auto-text: "On [date], [X] hours were logged across [N] categories. Most time was spent on [top category] ([Y] hours)."
   - Bullet list: Category → Hours
4. **Attachments section (if any):**
   - Image attachments: render as thumbnail grid (max 3 per row)
   - Document attachments: list with file name and linked hour

---

## ⚡ Performance Requirements

- `/api/logs` response: < 200ms for up to 100 entries
- Bulk save of 8 entries: < 500ms
- Suggestion autocomplete: render within 300ms of keystroke
- PDF generation: async only — never block the HTTP request
- Frontend bundle: code-split by route, no page should load > 200KB JS initial

---

## 🧪 Implementation Order

Build in this sequence to maintain a working state at every step:

1. **Database + Migrations** — set up MariaDB, run all migrations
2. **Auth** — Laravel Sanctum login/logout, Next.js login page
3. **Work Log CRUD** — backend API + basic frontend list/create
4. **Real-Time Log Page** — with autocomplete suggestions
5. **Lagging Mode** — `EditableGrid` + bulk save
6. **Missing Hours Detection** — scheduler job + gap banner
7. **Report Generation** — queued job + PDF Blade template
8. **PDF Download** — status polling + download endpoint
9. **Attachments** — upload, link to logs and reports
10. **Dashboard** — calendar heatmap, summary, alerts

---

## ✅ Definition of Done

Each feature is complete when:

- [ ] API endpoint is implemented and returns correct response shape
- [ ] Frontend page/component renders and handles loading/error states
- [ ] Keyboard shortcuts work as specified
- [ ] Works correctly on Firefox and Chrome
- [ ] No blocking operations on the main HTTP thread (PDF, heavy queries use queues or pagination)

---

## ⚠️ Hard Rules

- **Never block an HTTP request for PDF generation.** Always dispatch a job.
- **Never store log descriptions as unstructured blobs.** Use the structured `work_logs` schema.
- **Suggestions must be based on the authenticated user's own logs only.** Never mix users.
- **Lagging mode and real-time mode are separate UX flows.** Do not merge them.
- **All times must be stored in UTC.** Display in the user's `timezone` field.
- **Use transactions for all bulk operations.** If one entry fails, roll back all.

---

## 🔮 Future Enhancements (Do Not Build Now)

Note these for architecture decisions but do not implement:

- AI-generated summaries via LLM API
- Git commit import
- Google Calendar sync
- WhatsApp chat log import
- Activity auto-classification by description keyword

Design the schema and API to allow these to be added without breaking changes (e.g., the `source` enum field on `work_logs` already supports extension).
