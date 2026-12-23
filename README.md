# NEXORA AI

**Clear thinking. Ready for your notes.**

NEXORA AI is a calm, disciplined Progressive Web App built for focused college students and working professionals. It connects directly to Google Gemini to deliver clean, publication-ready prose, step-by-step derivations without raw LaTeX, PDF and image analysis, saved projects, and Markdown/PDF/DOCX export.

---

## Key Features

- **Automatic Smart Gemini Routing**: Defaults to `Auto`, picking `gemini-3.5-flash-lite` for sub-second answers and `gemini-helium` (adaptive thinking) for math, coding, essays, PDFs, images, and linked URLs—with automatic fallback if a model is busy.
- **Live Streaming & URL Reading**: Answers stream word by word as Gemini writes them, and pasted web links are automatically read via Gemini URL Context.
- **Notebook-Ready Writing**: Automatic formatting converts math into clean, readable symbols and structures explanations line by line for books, notes, and online publishing.
- **Voice, Read Aloud & Follow-Ups**: Built-in browser voice dictation, one-tap Read Aloud (`Listen`), and quiet follow-up actions (`Simplify further`, `Give an example`, `Quiz me`).
- **Focused Modes**: General Workspace, Assignment Assistant, Project Assistant, Research Assistant, Coding Assistant, and PDF & Document Lab.
- **Uploads & Exports**: Upload PDF, TXT, MD, CSV, JSON, PNG, JPG, or WEBP (up to 8 MB). Export any answer to Markdown, PDF, or DOCX, or copy to clipboard.
- **Four Reading Themes**: Switch seamlessly between Paper, Midnight, Matcha, and Dusk.
- **Private Accounts & Persistence**: Google Sign-In via Firebase Auth and per-user PostgreSQL storage with Drizzle ORM for chat history, saved projects, custom display names, and study stats.
- **Installable PWA**: Web App Manifest, Workbox service worker, offline indicator, and in-app install prompt.

---

## Environment Variables (Server-Side Only)

Copy `.env.example` to `.env` locally (or configure secrets in your hosting platform's environment settings). Never commit API keys or prefix private keys with `VITE_`.

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes | Free-tier key from Google AI Studio |
| `GEMINI_MODEL` | Optional | Defaults to `gemini-helium` |
| `RATE_LIMIT_PER_MIN` | Optional | Per-user burst cap (default `4`) |
| `RATE_LIMIT_PER_HOUR` | Optional | Per-user hourly cap (default `20`) |
| `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` | Yes | PostgreSQL connection parameters |

---

## Running Locally

```bash
npm install
npx drizzle-kit push --config=src/db/drizzle.config.ts --force
npm run dev
```

The Express server handles both `/api/*` routes and Vite middleware on port `3000`.
