# SyncSpace

Real-time collaborative document workspace. CRDT-based sync, live cursors, inline comments, version history, and AI-powered writing assistance — think "Notion meets Google Docs", lightweight and dev-friendly.

> **Status:** in active development. Features below describe the target scope.

## Features

- **Real-time collaboration** — conflict-free editing via Yjs CRDTs over WebSocket, with offline edits that sync on reconnect
- **Live presence** — see who is in a document, their cursors, and their selections
- **Rich text editor** — Tiptap with headings, lists, tables, code blocks, links, and slash commands
- **Version history** — automatic and manual snapshots, preview, and restore
- **Inline comments** — threaded discussions anchored to text, with resolve/unresolve
- **AI writing assistant** — summarize, rewrite, expand, shorten, fix, translate, or ask anything, streamed token by token
- **Document insights** — entity extraction, readability scores, table of contents, similarity check
- **Sharing** — collaborator roles and public read-only links
- **Import/export** — Markdown import/export and styled PDF export
- **GitHub sign-in** — OAuth 2.0 with JWT sessions
- **Dark/light theme**, responsive layout

## Architecture

```
Client (React + Tiptap + Yjs)
        │  HTTP + WebSocket
        ▼
Node.js server (Express + ws + y-websocket)
        │            │              │
   PostgreSQL      Redis      HTTP (internal)
   (Prisma)   (presence,           │
              rate limit)          ▼
                     Python intelligence service (FastAPI)
                     AI fallback chain: Gemini → Groq → OpenRouter
                     spaCy · textstat · scikit-learn · WeasyPrint
```

The client talks only to the Node.js server. The Python service is internal and handles AI, NLP analysis, and PDF generation.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Tiptap, Yjs, Zustand |
| Backend | Node.js, Express, ws, y-websocket, Prisma |
| Database | PostgreSQL, Redis |
| Auth | GitHub OAuth 2.0 (passport-github2), JWT |
| AI / NLP | Python 3.12, FastAPI, spaCy, textstat, scikit-learn, WeasyPrint |
| AI providers | Gemini (primary), Groq and OpenRouter (fallbacks) |
| DevOps | Docker Compose, GitHub Actions, ESLint, Prettier, Ruff |

## Project Structure

```
syncspace/
├── client/                  # React frontend
├── server/                  # Node.js backend + Prisma schema
├── services/intelligence/   # Python FastAPI service
├── docker-compose.yml
└── .github/workflows/       # CI
```

## Getting Started

### Prerequisites

- Node.js 20+
- Python 3.12+
- Docker + Docker Compose
- A GitHub OAuth App (Settings → Developer settings → OAuth Apps)
  - Homepage URL: `http://localhost:5173`
  - Callback URL: `http://localhost:3001/api/auth/github/callback`
- API keys for Gemini, Groq, and OpenRouter (at least one)

### Environment

Copy each `.env.example` to `.env` and fill in the values:

```env
# server/.env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/syncspace
REDIS_URL=redis://localhost:6379
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITHUB_CALLBACK_URL=http://localhost:3001/api/auth/github/callback
JWT_SECRET=
CORS_ORIGIN=http://localhost:5173

# services/intelligence/.env
GEMINI_API_KEY=
GROQ_API_KEY=
OPENROUTER_API_KEY=

# client/.env
VITE_API_URL=http://localhost:3001
VITE_WS_URL=ws://localhost:3001
```

### Run locally

```bash
docker-compose up -d postgres redis    # start databases
cd server && npm install && npx prisma migrate dev && npm run dev   # API on :3001
cd client && npm install && npm run dev                             # app on :5173
```

### Run the full stack in Docker

```bash
docker-compose up --build
```

## Scripts

| Command | Description |
|---|---|
| `cd server && npm run dev` | Start backend in watch mode |
| `cd client && npm run dev` | Start frontend dev server |
| `cd server && npx prisma migrate dev` | Run database migrations |
| `cd server && npx prisma studio` | Browse the database |
| `cd client && npm run build` | Production build of the client |
| `cd server && npm run build` | Production build of the server |
