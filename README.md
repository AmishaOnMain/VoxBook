# VoxBook

VoxBook is a personal, multi-user audiobook creation and listening platform. Users upload PDF documents—books, textbooks, study notes, and articles—and convert them into structured, chaptered spoken-word editions with persistent listening progress and a private personal library.

---

## Features

- **Multi-User Authentication & Isolation**: Email/password registration and login with bcrypt password hashing, JWT access tokens stored in `HttpOnly` cookies, CSRF double-submit verification, per-user SQLite records, and isolated user file storage (`storage/users/{user_id}/`).
- **PDF Extraction & Cleaning**: Powered by PyMuPDF (`pymupdf`), handling multi-page documents, repeated headers/footers, page number artifacts, hyphenated line-wraps, password-protected PDFs, corrupted files, and scanned-document detection.
- **Chapter & Section Detection**: Uses embedded PDF tables of contents, heading/font-size heuristics, and clean page-based section fallbacks.
- **Speech Narration Preparation**:
  - **Faithful mode**: Preserves source meaning while normalizing abbreviations (`i.e.`, `e.g.`, `Dr.`, `etc.`), currency (`$`, `₹`, `€`, `£`), percentages, ordinals, and measurement units.
  - **Study mode**: Adds clear section transitions, pauses, and academic symbol verbalization.
  - Side-by-side review and editing of original extracted text vs. prepared narration text prior to audio generation.
- **Real Neural Speech Generation**: Modular TTS provider layer backed by Edge TTS (`edge-tts`), background job queue with real chunk-by-chunk progress tracking, MP3 segment assembly, exact duration measurement (`mutagen`), and retry support.
- **Integrated Audiobook Player**: Persistent bottom mini-player and expandable full player with real HTML5 audio streaming, HTTP `Range` request seeking, playback speed (`0.75x`–`2x`), volume/mute, chapter switching, and automatic saved resume position.
- **Editorial Book Covers**: Deterministic typographic SVG book covers generated per book without stock photos.

---

## Architecture

- **Backend**: FastAPI + SQLAlchemy 2.x + SQLite + PyMuPDF + Edge TTS + Mutagen
- **Frontend**: React 18 + Vite + Tailwind CSS + React Router + Lucide Icons
- **Storage**: Metadata and progress in SQLite (`backend/voxbook.db`); uploaded PDFs, generated MP3 audio, and SVG covers stored on disk under `backend/storage/users/{user_id}/`.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Backend API | Python 3.11+, FastAPI, Uvicorn |
| Database & ORM | SQLite, SQLAlchemy |
| Authentication | PyJWT, bcrypt, HTTP-only cookies, CSRF token |
| PDF Processing | PyMuPDF (`pymupdf`) |
| Speech Synthesis | `edge-tts` (modular `TTSProvider`) |
| Audio Metadata | `mutagen` |
| Frontend | React, Vite, Tailwind CSS, React Router, `lucide-react` |

---

## Project Folder Structure

```text
voxbook/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── serializers.py
│   │   │   └── routes/
│   │   │       ├── audio.py
│   │   │       ├── auth.py
│   │   │       ├── books.py
│   │   │       ├── chapters.py
│   │   │       ├── dashboard.py
│   │   │       ├── jobs.py
│   │   │       ├── progress.py
│   │   │       ├── settings.py
│   │   │       └── upload.py
│   │   ├── database/
│   │   │   ├── connection.py
│   │   │   ├── models.py
│   │   │   └── repository.py
│   │   ├── schemas/
│   │   ├── services/
│   │   │   ├── audio_service.py
│   │   │   ├── auth_service.py
│   │   │   ├── chapter_detector.py
│   │   │   ├── cover_service.py
│   │   │   ├── document_cleaner.py
│   │   │   ├── narration_service.py
│   │   │   ├── pdf_service.py
│   │   │   ├── progress_service.py
│   │   │   ├── storage_service.py
│   │   │   ├── text_normalizer.py
│   │   │   └── tts_service.py
│   │   ├── utils/
│   │   ├── workers/
│   │   │   └── audio_worker.py
│   │   ├── config.py
│   │   └── main.py
│   ├── storage/
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── styles/
│   │   └── utils/
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.js
│   └── vite.config.js
├── start.ps1
└── README.md
```

---

## Setup Instructions

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

*(On macOS/Linux, use `source .venv/bin/activate` and `cp .env.example .env`.)*

### 2. Frontend Setup

```powershell
cd frontend
npm install
```

---

## Environment Variables (`backend/.env`)

See `backend/.env.example` for all supported variables:

- `DATABASE_URL`: SQLite database URL (default `sqlite:///./voxbook.db`)
- `STORAGE_DIR`: Directory for user uploads, covers, and generated MP3 audio (default `./storage`)
- `MAX_UPLOAD_SIZE_MB`: Maximum allowed PDF size in MB (default `50`)
- `JWT_SECRET_KEY`: Secret signing key for session JWTs (change in production)
- `COOKIE_SECURE`: Set `true` behind HTTPS in production; `false` for local HTTP development
- `CORS_ORIGINS`: Comma-separated allowed frontend origins (default `http://localhost:5173,http://127.0.0.1:5173`)
- `TTS_PROVIDER`: Speech synthesis provider (`edge`)
- `LLM_API_URL`, `LLM_API_KEY`, `LLM_MODEL`: Optional external OpenAI-compatible endpoint for narration phrasing enhancement (not required; deterministic normalization works out of the box).

---

## Running the Application

### Option A: Separate Terminals (Recommended)

**Terminal 1 — Backend (http://127.0.0.1:8000):**
```powershell
cd backend
.\.venv\Scripts\uvicorn app.main:app --reload
```

**Terminal 2 — Frontend (http://localhost:5173):**
```powershell
cd frontend
npm run dev
```

Interactive API documentation is available at `http://127.0.0.1:8000/docs`.

### Option B: Convenience Startup Script (Windows PowerShell)

```powershell
.\start.ps1
```

---

## Known Limitations

- **Scanned PDFs**: VoxBook extracts embedded text from PDFs. Scanned image-only PDFs without an embedded text layer are detected and reported clearly, as OCR is not bundled in this release.
- **TTS Network Dependency**: Voice listing and audio synthesis use Microsoft Edge TTS (`edge-tts`), which requires outbound internet access when generating new audio. Previously generated audiobooks play offline from local disk storage.

---

## Troubleshooting

- **Python store alias error on Windows**: If `python` fails, ensure Python 3.11+ is on `PATH` or create the virtual environment with `python3.11 -m venv .venv`.
- **Voices fail to load or audio generation fails**: Verify your internet connection and firewall allow HTTPS/WebSocket connections to `speech.platform.bing.com`. Use **Retry Failed Audio Generation** on the book page to resume from where generation stopped.
- **Session not persisting**: Ensure you access the frontend via `http://localhost:5173` (which proxies `/api` to `http://127.0.0.1:8000` so cookies stay same-origin) and that `COOKIE_SECURE=false` in local HTTP development.
