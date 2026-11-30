---
name: project-overview
description: iwan-platform — Arabic/English/Russian tutoring platform tech stack, key models, and feature state
metadata:
  type: project
---

Next.js 15 app (app router), MongoDB/Mongoose, next-intl (ar/en/ru, default ar), NextAuth, Agora RTC for video (agora-rtc-react, token endpoint at /api/agora/token — also mints an Agora Signaling/RTM token), Cloudflare R2 (S3 API) for recordings and class artwork, Cloudflare Workers AI (FLUX.1 schnell) for class pictures, Gemini for session notes and art briefs, Tailwind + shadcn/ui.

**Key models:** User, TeacherProfile, StudentProfile, Class (totalSessions + curriculum + imageKey/imageTallKey/imageUpdatedAt), Booking, Slot, TopUpRequest, AssignmentSubmission, Recording (new), SessionTranscript (new).

**Payment:** Credits-based (LE balance), InstaPay top-up with admin approval.

**Features shipped (2026-06-27):**
- Class creation wizard (2-step): step 1 = class details, step 2 = total sessions + assignments per session (marks).
- AssignmentSubmission model + API routes (`/api/assignments`, `/api/assignments/[id]`).
- Teacher assignments review page (`/dashboard/teacher/assignments`): view submissions, approve/reject with mark + feedback, preview file.
- Student progress page (`/dashboard/student/progress`): see curriculum per enrolled course, upload assignments, view marks.
- Admin delete: DELETE `/api/admin/delete` handles `type: "class"|"user"`, cascades to submissions/profiles/bookings.
- Admin teachers/classes pages now client-side with delete buttons.
- Student bookings and browse-teachers pages fully translated (no hardcoded English).
- All i18n strings in `messages/en.json`, `messages/ar.json`, and `messages/ru.json` (Russian added 2026-07-29; tests/messages.test.ts enforces key parity).

**Features shipped (2026-07-29):**
- **Session recording → R2.** Teacher-only, desktop browsers with webm MediaRecorder. Their browser composites all tiles onto a 1280x720/15 fps canvas + Web Audio mix (`components/video/recordingComposite.ts`), records webm vp8/opus, and PUTs 5 MiB parts to presigned R2 multipart URLs mid-session (`components/video/useSessionRecorder.ts`). Server owns Create/ListParts/Complete/Abort (`lib/r2.ts`); rules + constants in `lib/recording.ts`, DB transitions in `lib/recordingStore.ts`, cron sweep in `lib/recordingSweep.ts`. Routes: `/api/recordings` (start), `/api/recordings/[id]/parts` (URL batch + heartbeat), `/api/recordings/[id]/complete`, `/api/recordings/active` (badge poll, 20 s). Playback: `/[locale]/session/[bookingId]/recordings` + `RecordingsLink` on booking cards. 7-day retention (R2 lifecycle mirrors `RETENTION_DAYS`); recordings are keyed by **channel**, not booking.
- **Live translated captions (free).** Each participant transcribes their own mic (Web Speech API), publishes over Agora Signaling / RTM 2.x on the RTC channel name (`components/video/useRtmChannel.ts`), and translates finals on-device with Chrome's built-in Translator API (`components/video/translator.ts`); senders attach translations so phones only display. Protocol + display logic in `lib/captions.ts` (unit-tested); UI in `CaptionsOverlay.tsx` / `CaptionsMenu.tsx`. Fail-soft: no Signaling / no STT / no translator never affects the call. Opt-in with consent note.
- **AI session notes (group classes only).** Final captions → `/api/transcripts` → `SessionTranscript` keyed by (channel, Cairo dateKey); hourly cron summarizes quiet sessions with `gemini-3.6-flash` (2.5-flash was retired by Google on 2026-09-12 and returned 404) into en/ar/ru in one call, then deletes the raw lines (`lib/sessionNotes.ts`, `lib/sessionNotesSweep.ts`, `lib/gemini.ts`). Read via `/api/classes/[id]/notes?locale=` (viewer's language only) and rendered by `components/class/ClassSessionNotes.tsx` on class cards.
- **New env vars:** `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `GEMINI_API_KEY` (documented in SETUP.md, which also holds the required bucket CORS + 7-day lifecycle rules and the free-tier limits).
- **New crons (vercel.json):** `/api/cron/recordings-sweep` hourly at :00, `/api/cron/session-notes` hourly at :15 — both authorized with `CRON_SECRET`.
- Full write-up: `~/repo/docs/iwan-recording-captions-notes-2026-07-29.md`; decision record: `~/repo/docs/adr/0003-client-side-recording-r2-and-asymmetric-captions.md`.

**Why:** User wants course-style classes with assignment tracking, not just one-off sessions.

- **Class artwork + sharing (2026-09-12).** Every class gets a picture: Gemini writes an English art brief from the class details, Cloudflare Workers AI FLUX.1 schnell draws it (free 10k neurons/day), sharp cuts a wide 1200x630 and a tall 900x1200 and composites `public/logo.png` on a cream plate, both stored in R2 under `class-images/<id>/<ts>-<shape>.jpg`. Prompts forbid all lettering — these models cannot spell, and invented Arabic looks broken. Generation runs in `after()` on class create; teachers can Regenerate or Upload their own (≤4 MB, jpeg/png/webp) in the edit dialog. Public picture route `/api/classes/[id]/image?v=<ts>[&shape=tall]` (immutable cache, versioned key). New public page `/[locale]/classes/[id]` carries the Open Graph tags WhatsApp/Telegram read (no price, no enrolment counts — signed-out visitors never see those). Home page: portrait 3D flip-card carousel, endless (`lib/carousel.ts`), Details flips, picture opens a modal over a blurred page. New env var `CLOUDFLARE_AI_TOKEN`. Docs: ~/repo/docs/iwan-class-artwork-sharing-2026-09-12.md + adr/0018.

- **"Sahn" redesign (2026-11-28).** Limestone / burgundy / gilt palette and tokens in `app/globals.css` (`ground`, `paper`, `ink`, `burgundy`, `gilt`, `rule`); fonts Reem Kufi (headings, buttons), Amiri (Arabic body), Spectral (Latin/Cyrillic body) loaded in `app/layout.tsx`; cartouche buttons with `gilt` / `onphoto` variants for use over photographs. Home page sections live in `components/landing/` (Hero + shelf, WaysIn, StatsBar, SubjectGrid, HadithBanner, HowItWorks, FAQSection, Footer). Inner pages keep their layout and only take the new skin.

- **Camera beside screen share + pen (2026-11-28).** A sharer joins the room a second time as `<userId>-screen` (`lib/screenShare.ts`, `components/video/useScreenShare.ts`; token route takes `screen: true`), so the camera keeps being sent; tiles pair the two connections and show the camera as a small top-left window (`ScreenTile.tsx`). Pen / text box / eraser / colours on any shared screen: pen lines and typed texts are room-channel messages of type `draw` (`lib/annotations.ts`, `AnnotationLayer.tsx`), positions relative to the picture, sent every 150 ms while the pen is down (Signaling allowance), painted into the recording too. Top-up receipts are shrunk in the browser before upload; the admin list refreshes on tab focus.

- **A time per weekday for classes (2026-11-28).** `Class.dayTimes: [{ day, startUtcMinute, durationMinutes }]` (optional; a day without an entry uses the first session's time, so old classes are unchanged). All session maths is in `lib/schedule.ts` (`nearestClassSession`, `classSessionOnDay`, `parseDayTimes`); any query that feeds it must select `dayTimes` along with `daysOfWeek`. Admin: pending top-up count on the overview and as a badge on the sidebar's top-up link.

- **Roster, room moderation, admin join, price privacy (2026-11-30).** Teacher class card: the student count opens the list of enrolled names with Remove (`components/class/ClassRosterDialog.tsx`, `lib/classRoster.ts`, `/api/classes/[id]/students`); removal cancels the booking, frees the seat and refunds the full amount paid. The admin classes page opens the same list read-only. In the room the teacher can End for everyone or Remove one participant: `moderation` room messages, trusted only from the booking's teacher (`mustLeaveRoom` in `lib/captions.ts`), shown only while Signaling is connected, not server-enforced. Admin: `/dashboard/admin/meetings` lists one row per room and joins any confirmed booking at any time (`lib/sessionAccess.ts` is the single rule for the session page, token route and recording poll; the admin's user id is `admin-system`, not an ObjectId). A teacher never sees a colleague's prices (`isOtherTeacher` / `canSeeTeacherPrices` in `lib/pricing.ts`; `serializeClass` and `listPublicClasses` / `getPublicClass` now take the viewer). The help bubble is hidden in the classroom (`isClassroomPath`).

- **Enrol now, pay later (2026-11-30).** Paid classes have a second enrol button; `POST /api/bookings` with `payLater: true` (classes only) charges through `chargeStudentOnCredit` (`lib/wallet.ts`), which may take `User.balance` below zero. A top-up settles it. Balances are shown left-to-right and red when negative. No debt limit yet.
