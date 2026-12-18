# CampusCare

AI-powered smart campus issue reporting and resolution platform built with React, JavaScript, and Vite.

## Objectives

1. **Streamlined Issue Reporting:** Allow students to report campus maintenance problems with structured location details (Building, Floor, Room) and photographic evidence.
2. **Local-First Language Moderation:** Detect and sanitize abusive, insulting, threatening, or inappropriate language locally using a configurable dictionary before any external AI call or storage.
3. **AI-Assisted Complaint Rewriting:** Convert informal or emotionally worded drafts into clear, professional maintenance requests while preserving user control (**Accept Suggestion**, **Edit Manually**, **Regenerate Suggestion**, and **Submit Complaint**).
4. **End-to-End Complaint Tracking:** Generate unique tracking IDs and follow tickets through `Pending`, `Assigned`, `In Progress`, and `Resolved` stages.

## Features

- **Student Dashboard:** Summary metrics (Total, Pending, and Resolved complaints), recent activity list, and quick navigation to report or track issues.
- **Report an Issue & Photo Upload:** Supports `JPG`, `JPEG`, `PNG`, and `WEBP` up to `5 MB` with client-side validation, image preview, replace/remove controls, and canvas compression for `localStorage` persistence.
- **AI Assistant Panel:**
  - Runs local moderation (`src/config/moderationDictionary.js`) before any external request; raw unfiltered abusive text is never stored or transmitted.
  - Displays session-only original text, moderation result (with heuristic disclaimer), improved description, suggested category, and clarity feedback.
  - Clearly distinguishes **Gemini AI Generated** results (when the optional server proxy is configured) from **Deterministic Fallback** results.
- **Complaint Tracking:** Unique IDs (`CC-2026-101`+), search and filters (origin, status, category), sample vs. live submission badges, clickable photo lightbox, status stepper, and staff update notes.

## Technology Stack

- **Frontend:** React 19, JavaScript (ES Modules), Vite 6, CSS3
- **Client Persistence:** Browser `localStorage` (with pre-seeded sample tickets distinguished from user submissions)
- **Optional AI Proxy Server:** Node.js built-in `http` module (`server/aiServer.js`) calling the Google Gemini `generateContent` REST API (no OpenAI API used)

## Installation

```bash
npm install
```

## Environment Variables (Optional Gemini Integration)

API keys are stored exclusively on the server and are never exposed in frontend code. Copy `.env.example` to `.env` if you want to enable live Gemini rewriting via the local Node proxy:

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
PORT=3001
```

> Without `GEMINI_API_KEY`, CampusCare automatically uses its local deterministic rewriting fallback and clearly labels responses as **Deterministic Fallback**.

## Running Locally

Start the React frontend (works standalone with deterministic fallback):

```bash
npm run dev
```

Optionally, start the server-side Gemini proxy in a second terminal:

```bash
GEMINI_API_KEY=your_gemini_api_key_here npm run dev:server
```

Build for production:

```bash
npm run build
```

## Moderation Disclaimer

Local moderation uses a configurable dictionary and pattern rules (`src/config/moderationDictionary.js`). It reduces offensive and threatening phrasing prior to processing and prevents raw flagged text from being saved or sent externally, but automated text moderation is not foolproof.
