# Delta Worklog System — brief.md

## 🎯 Objective

Build a web application that allows users to:

1. Log work hourly (real-time)
2. Create and edit lagging (backfilled) reports efficiently
3. Generate structured reports (daily/weekly)
4. Export reports as PDF with proof attachments

The system must prioritize **speed of input** and **minimal manual editing**, especially for lagging reports.

---

## 🧠 Core Problem

Users often forget to log work hourly and must:

* Backfill multiple hours or days
* Reconstruct activities manually
* Spend too much time editing reports

We need a system that:

* Suggests entries
* Allows batch editing
* Minimizes repetitive typing

---

## ⚙️ Tech Stack

### Backend

* Laravel (API, Scheduler, Queue, PDF generation)

### Frontend

* Next.js (dashboard UI)

### Database

* MariaDB

### PDF

* DOMPDF (initial)
* Option to upgrade to Snappy (wkhtmltopdf)

---

## 🧩 Core Features

### 1. Hourly Logging (Real-Time Mode)

* Input fields:

  * Time range (auto-filled per hour)
  * Activity description
  * Category (Dev, Meeting, Support, etc.)
  * Attach proof (image/file)

* Features:

  * Auto-reminder every hour
  * Quick input (keyboard-first UX)

---

### 2. Lagging Report Mode (IMPORTANT)

#### Goal:

Allow user to fill multiple missing hours quickly with minimal effort

#### Features:

##### a. Bulk Time Selection

* Select time range:

  * Example: 09:00–15:00

##### b. Smart Entry Generator

* User inputs:

  * Short summary (e.g. "Fix API bug & testing")

* System expands into:

  * 6 hourly entries (auto-generated)

##### c. Editable Grid View

* Table format:

  * Rows = hours
  * Columns = time, activity, category

* User can:

  * Edit inline
  * Copy/paste rows
  * Drag to duplicate

##### d. Smart Suggestions

* Based on:

  * Previous logs
  * Frequent activities

Example:
Typing "fix" → suggests:

* "Fix API bug"
* "Fix UI issue"

##### e. Autofill Patterns

* Repeat last activity
* Fill empty slots with previous pattern

---

### 3. Report Generation

#### Types:

* Daily report
* Weekly report

#### Structure:

* Time range
* Activity list
* Summary section (auto-generated)
* Attachments

---

### 4. PDF Export

* Clean formatted report
* Includes:

  * Hourly breakdown
  * Summary
  * Proof attachments (optional thumbnails)

---

### 5. Attachments / Proof

* Upload:

  * Images
  * Documents

* Linked to:

  * Specific hour OR entire report

---

### 6. Automation

#### Scheduler (Laravel)

* Hourly reminder notification
* Detect missing logs

#### Auto-Flag Lagging

* If user misses logs:

  * Mark as "lagging"
  * Suggest bulk fill

---

## 🗄️ Database Design (High-Level)

### users

### work_logs

* id
* user_id
* start_time
* end_time
* description
* category
* is_generated (boolean)
* source (manual / auto / bulk)

### reports

* id
* user_id
* date
* summary

### attachments

* id
* work_log_id (nullable)
* report_id (nullable)
* file_path

---

## 🔁 Key Workflows

### Real-Time Flow

1. User gets hourly reminder
2. Inputs log
3. Stored immediately

---

### Lagging Flow

1. System detects missing hours
2. User selects time range
3. Inputs 1 summary
4. System generates multiple logs
5. User edits inline (fast)
6. Save all

---

### Report Flow

1. User selects date
2. System compiles logs
3. Auto-generates summary
4. Export PDF

---

## ⚡ UX Requirements

* Keyboard-first input (very fast)
* Minimal clicks
* Inline editing (no modal spam)
* Bulk actions (critical)
* Smart suggestions (typeahead)

---

## 🚀 Future Enhancements (Optional)

* AI-generated summaries
* Activity classification
* Integration with:

  * Git commits
  * Calendar
  * WhatsApp logs

---

## ⚠️ Constraints

* Must remain lightweight (no microservices)
* Must work fast on low-spec machines
* Avoid overengineering

---

## ✅ Success Criteria

* User can fill 6 hours of lagging report in < 2 minutes
* PDF export is clean and usable as proof
* Minimal manual typing required

---

## 🔥 Important Notes for Implementation

* Use queue for PDF generation (do NOT block request)
* Separate real-time vs lagging logic clearly
* Optimize for UX speed, not just features
* Store logs in structured format (not plain text blobs)

---
