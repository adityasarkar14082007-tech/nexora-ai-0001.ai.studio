# NEXORA AI

**One question. Four AI models. One carefully combined and improved answer.**

NEXORA AI is a minimal, mobile-first Progressive Web App built for college students and working professionals. It sends every question concurrently to four independent AI models across Google Gemini, GroqCloud, and OpenRouter (two distinct free models), compares their answers, flags disagreements and unsupported claims, and synthesizes one clean final answer.

---

## Key Features

- **4-Model Synthesis Pipeline**: Queries Google Gemini, GroqCloud, and two free OpenRouter models simultaneously via `Promise.allSettled`.
- **Answer Manager**: Uses Gemini (or Groq fallback) to remove repetition, highlight disagreements, note uncertainty, flag unsupported claims, and preserve verifiable source URLs without treating majority agreement as proof.
- **View AI Contributions**: Expandable panel under each answer to inspect every individual model's raw response, status, and response time.
- **Student & Professional Assistants**: Dedicated modes for General Synthesis, Assignment Assistant, Project Assistant, Research Assistant, Coding Assistant, PDF & Document Lab, and Image Studio.
- **Uploads & Exports**: Upload PDF, TXT, MD, CSV, JSON, PNG, JPG, or WEBP (up to 8 MB). Export any answer to Markdown, PDF, or DOCX, or copy to clipboard.
- **Private Accounts & Persistence**: Google Sign-In via Firebase Auth and per-user PostgreSQL storage with Drizzle ORM for chat history, saved projects, and model preferences.
- **Free-Tier Safeguards**: Strict server-side rate limiting (`RATE_LIMIT_PER_MIN` / `RATE_LIMIT_PER_HOUR`), OpenRouter free-model allowlisting, and zero automatic paid billing activation.
- **Installable PWA**: Standalone Web App Manifest, Workbox service worker, 192×192 and 512×512 PNG icons (including a dedicated maskable icon with safe-zone padding), iOS `apple-touch-icon`, offline banner, and an in-app install prompt.

---

## Environment Variables (Server-Side Only)

Copy `.env.example` to `.env` locally (or configure secrets in your hosting platform's environment settings). Never commit API keys to GitHub or prefix private keys with `VITE_`.

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes (for Gemini) | Free-tier key from Google AI Studio |
| `GEMINI_MODEL` | Optional | Defaults to `gemini-helium` |
| `GROQ_API_KEY` | Optional (Recommended) | Free key from `https://console.groq.com/keys` |
| `GROQ_MODEL` | Optional | Auto-selected from Groq's live `/models` catalog if omitted |
| `OPENROUTER_API_KEY` | Optional (Recommended) | Free key from `https://openrouter.ai/keys` |
| `OPENROUTER_MODEL_1` | Optional | First free OpenRouter model ID (auto-selected if omitted) |
| `OPENROUTER_MODEL_2` | Optional | Second distinct free OpenRouter model ID (auto-selected if omitted) |
| `HF_TOKEN` | Optional | Free Hugging Face token to enable Image Studio (`FLUX.1-schnell` default) |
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

---

## Project Structure

```
server.ts                     Express API server + Vite dev/prod mounting
server/
  modes.ts                    Student & professional assistant mode definitions
  answerManager.ts            4-model fan-out + Gemini/Groq Answer Manager synthesis
  pdfExtract.ts               PDF & text extraction via unpdf
  rateLimit.ts                Sliding-window per-user rate limiter
  providers/
    types.ts                  Shared provider interfaces
    gemini.ts                 Google Gemini (@google/genai Interactions API)
    groq.ts                   GroqCloud REST adapter + dynamic model discovery
    openrouter.ts             OpenRouter REST adapter + free-only catalog guard
src/
  db/
    schema.ts                 Drizzle PostgreSQL schema
    index.ts                  Lazy pg.Pool connection
    drizzle.config.ts         Drizzle Kit config
    repository.ts             User-scoped CRUD queries
  lib/
    firebase.ts               Client Firebase Auth helper
    firebase-admin.ts         Server ID token verifier
  middleware/auth.ts          Bearer token middleware
  hooks/usePWAInstall.ts      Install prompt + online status hooks
  utils/exportDocs.ts         Markdown, PDF (jsPDF), and DOCX export helpers
  components/                 Modular monochrome UI components
public/
  icon.svg                    Brand icon
  pwa-192x192.png             Android/Chrome icon (192x192)
  pwa-512x512.png             Android/Chrome icon (512x512)
  pwa-maskable-512x512.png    Maskable icon with safe-zone padding
  apple-touch-icon.png        iOS home screen icon (180x180)
```

---

## Testing Android & iOS PWA Installation

1. Open the deployed HTTPS URL in **Chrome on Android**.
2. Wait for the **Install app** button in the top bar or sidebar (or use Chrome menu → **Add to Home screen / Install app**).
3. Launch NEXORA AI from your home screen and verify it opens in standalone full-screen mode without a browser address bar.
4. On **iPhone / iPad Safari**, tap **Install app** for guided steps (**Share → Add to Home Screen**).
5. Toggle Airplane Mode briefly to confirm the offline interface banner and cached shell load cleanly.

---

## Deploying to GitHub & Production

1. Push the repository to GitHub (confirm `.env` is ignored by `.gitignore`).
2. For production hosting with Node.js/Express (Cloud Run, Render, Railway, or Vercel serverless adapters for `server.ts`), set all server environment variables listed above and run `npm run build` followed by `npm start`.
