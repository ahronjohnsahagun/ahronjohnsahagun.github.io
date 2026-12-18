# RY — AI smart personal assistant

A self-hosted web app: streaming chat with tools, planner (tasks, calendar, reminders, focus), file & archive analysis, image studio, documents, data analysis, Code Studio, whiteboard, private/locked conversations, share links, profile and onboarding. RY presents as an AI and never as a human.

Node 22 · Express 5 · SQLite (WAL + FTS5) · vanilla ES-module frontend with **no build step for deployers** (libraries are self-hosted in `public/vendor`; strict CSP, no CDN scripts except the optional Pyodide download inside the code sandbox).

## Run it

```bash
cp .env.example .env        # fill APP_SECRET, LLM_API_KEY, LLM_MODEL at minimum
npm ci
npm start                   # http://localhost:3000
```
Docker: `docker build -t ry . && docker run -p 3000:3000 -v ry-data:/data --env-file .env ry`.
Render: `render.yaml` (needs a persistent disk and an always-on instance — reminders are sent by an in-process scheduler, so sleeping/serverless hosts will miss them).

`npm run vendor` rebuilds `public/vendor` from devDependencies (only needed when upgrading front-end libraries; the built files are included).

## What needs which key

| Feature | Needs | Without it |
|---|---|---|
| Chat, tools, summaries, titles | `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL` | Chat says it isn't configured; everything else still works |
| Image create/edit | `IMAGE_PROVIDER` (openai/stability) + key | Image Studio shows "not set up"; only provider-supported options are ever shown |
| Server voice (STT/TTS) | `SPEECH_PROVIDER=openai` + key | Browser speech is used where supported; otherwise mic/read-aloud say unavailable |
| Live web research + citations | `SEARCH_PROVIDER` (tavily/brave) + key | RY answers from the conversation and says it can't browse |
| Remote code languages | `CODE_RUNNER_URL` (Piston-compatible) | JavaScript, Python (in-browser Pyodide) and HTML preview only |
| Push notifications | VAPID keys | In-app notifications only |
| Email (password reset) | `SMTP_URL` | Reset by email unavailable |
| Google Calendar import | Google OAuth client | ICS import/export always available |

## Verification status (read this before relying on anything)

**Verified in this repo, by automated tests** (`npm test` → 48 pass; `npm run test:ui` → real Chromium):
- Auth, CSRF, lockouts, per-user isolation (other users' resources 404), settings validation.
- Profile (preferred name, optional gender, avatar type/25 MB/dimension validation, crop), onboarding and the exact welcome line.
- Conversations: unlimited pins + persisted drag order, folders (deleting a folder keeps chats), archive, search across titles and content, delete confirmation.
- Privacy lock: PIN/password/passkey, server-side enforcement on direct API calls (423), lockout, recovery that never exposes content, inactivity expiry. Passkeys were tested with Chromium's **virtual authenticator** — not real phone/Touch ID/Windows Hello hardware.
- Share links: selected-messages-only, no leakage of profile/system data, restricted-by-email, expiry, revoke, uniform 404, never bypass a lock, `noindex`.
- Uploads: resumable chunks, dedup, size/type limits, locked-file protection; archives (ZIP-slip, symlinks, bombs, passwords, TAR/GZ/BZ2/XZ/7Z, hand-built RAR4).
- Planner: DST-correct recurrence, conflict detection with alternatives, ICS round trip, reminders firing from the scheduler, focus sessions on the server clock.
- Agent safety: consequential actions need a user Confirm; replay and cross-user attempts are rejected; tool results are verified by read-back.
- Code Studio: JavaScript runs in a worker inside a sandboxed iframe with an opaque origin; an infinite loop is stopped after 15 s; the code cannot see the page, cookies or storage.
- UI: Chromium smoke tests of every page, mobile layout (390 px, no horizontal overflow), axe-core WCAG 2.1 AA audit with no violations on the audited pages in light and dark.

**Verified only against a local mock, not a real provider:** all LLM behaviour (streaming, tool-calling, titles, summaries, continuation). The mock proves RY's handling, **not** the quality or exact API behaviour of any provider. Image, speech, search, Google and push providers have **not** been called live (no keys were available). Run a real smoke test with your keys before launch.

**Not verified:** Python in the code sandbox (it downloads Pyodide from cdn.jsdelivr.net at run time; the test environment had no such access), RAR5/compressed RAR, legacy Office formats via LibreOffice, ffmpeg-based video paths, real-device biometrics, load/scale testing, screen-reader testing by a human, any deployment (none was done and no URL exists).

## Known limits (stated honestly in the UI too)
- Scanned PDFs/images are not OCR'd; RY reports what was and wasn't read (`coverage`) instead of claiming a full read.
- The server never executes uploaded files or user code.
- Storage is one SQLite file plus files on disk: single instance, vertical scaling. Limits are configurable and shown before upload; nothing is called "unlimited".
- `npm audit --omit=dev` reports 5 moderate advisories through the ExcelJS dependency chain (a glob path in document writing that no user input reaches). Re-check before launch.
- Secondary text colour is `#716672` (slightly darker than the `#827783` in the brief) to meet WCAG AA contrast.
- The Google Calendar OAuth flow is implemented but untested against Google.

## Security notes
Secrets live only in server env vars; passwords use scrypt; sessions are httpOnly cookies with per-session CSRF tokens; stored third-party tokens are AES-256-GCM encrypted; share tokens are stored hashed; uploads are magic-byte checked and content-addressed; URLs fetched by tools go through an SSRF guard; external content is treated as untrusted data, not instructions.
