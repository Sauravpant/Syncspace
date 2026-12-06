<div align="center">

# SyncSpace

**A real-time collaborative document workspace with AI-powered writing assistance.**

Write together, see each other's cursors live, discuss inline, roll back to any version, and get AI help without leaving the page.

[![CI](https://github.com/Sauravpant/Syncspace/actions/workflows/ci.yml/badge.svg)](https://github.com/Sauravpant/Syncspace/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)

</div>

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [Project Structure](#project-structure)
- [API Overview](#api-overview)
- [Development](#development)
- [Roadmap](#roadmap)
- [Contributing](#contributing)

---

## Overview

SyncSpace is a collaborative rich-text editor in the spirit of Notion and Google Docs, built to be lightweight, fast, and developer-friendly.

Collaboration is powered by **CRDTs (Yjs)**. Every client holds a full copy of the document and edits merge automatically and deterministically. There is no central conflict-resolution logic, and offline edits reconcile on reconnect.

A separate **Python intelligence service** provides AI writing assistance and document analysis. It uses a provider fallback chain (Gemini → Groq → OpenRouter), so a single provider outage never breaks the experience.

> **Status:** SyncSpace is under active development. The features below describe the target scope; see the [Roadmap](#roadmap) for progress.

---

## Features

### Collaboration
- **Conflict-free real-time editing** — Yjs CRDT sync over WebSocket
- **Live presence** — avatars of active users, named colored cursors, and highlighted selections
- **Offline support** — keep editing while disconnected; changes merge on reconnect
- **Inline comments** — threaded discussions anchored to text that move as the document changes
- **Sharing and roles** — invite collaborators, manage permissions, or publish a read-only public link

### Editing
- **Rich text** — headings, lists, tables, code blocks, links, and more via Tiptap
- **Slash commands** — type `/` to insert any block
- **Version history** — automatic and manual snapshots with preview and one-click restore
- **Import / export** — Markdown in and out, plus styled PDF export

### AI Assistance
- **Writing actions** — summarize, rewrite, expand, shorten, fix grammar, translate
- **Ask anything** — free-form prompts about the document or selection
- **Streaming responses** — tokens appear as they are generated; accept, discard, or retry
- **Resilient providers** — automatic failover from Gemini to Groq to OpenRouter on errors or timeouts
- **Document insights** — named entities, readability scores, auto-generated table of contents, document similarity

### Platform
- **GitHub sign-in** — OAuth 2.0 with JWT sessions in httpOnly cookies
- **Rate limiting** — Redis token bucket on AI endpoints
- **Dark and light themes** — follows system preference, remembers your choice
- **Responsive** — usable on desktop and mobile

---

## Architecture

```mermaid
flowchart TD
    subgraph Client["Client — React + Tiptap + Yjs"]
        UI[UI / Zustand stores]
        Editor[Tiptap editor]
        YDoc[Yjs document]
    end

    subgraph Server["Node.js server — Express + ws"]
        API[REST API]
        WS[y-websocket sync]
        Auth[GitHub OAuth + JWT]
        Intel[Intelligence client]
    end

    subgraph Python["Python intelligence service — FastAPI"]
        AI[AI fallback chain]
        NLP[spaCy · textstat · scikit-learn]
        PDF[WeasyPrint PDF]
    end

    PG[(PostgreSQL)]
    RD[(Redis)]
    LLM{{Gemini → Groq → OpenRouter}}

    UI -- HTTP --> API
    YDoc <-- WebSocket --> WS
    API --> PG
    WS --> PG
    API --> RD
    WS --> RD
    Auth --> PG
    API --> Intel
    Intel -- internal HTTP / SSE --> Python
    AI --> LLM
```

**Design principles**

- **The client talks only to Node.js.** The Python service is internal and never exposed publicly.
- **The server is a relay, not an arbiter.** Yjs resolves conflicts on each client; the server broadcasts updates and persists state.
- **Persistence is debounced.** Document state is saved to PostgreSQL 2 seconds after changes. A room is unloaded from memory 30 seconds after the last client leaves.
- **Each language does what it does best.** Node.js handles real-time sync, auth, and CRUD. Python handles AI SDKs, NLP, and PDF rendering.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Tiptap, Yjs, Zustand, React Router |
| **Backend** | Node.js, Express, ws, y-websocket, Prisma |
| **Data** | PostgreSQL (documents, users, versions), Redis (presence, pub/sub, rate limiting) |
| **Auth** | GitHub OAuth 2.0 (passport-github2), JWT |
| **Intelligence** | Python 3.12, FastAPI, spaCy, textstat, scikit-learn, WeasyPrint |
| **AI Providers** | Gemini (primary), Groq and OpenRouter (fallbacks) |
| **Tooling** | Docker Compose, GitHub Actions, ESLint, Prettier, Ruff |

---

## Getting Started

### Prerequisites

| Requirement | Version |
|---|---|
| Node.js | 22 or later |
| Python + [uv](https://docs.astral.sh/uv/) | Python 3.12 (uv installs it) |
| Docker + Docker Compose | recent |
| GitHub OAuth App | see below |
| AI API key | Gemini, Groq, or OpenRouter (at least one) |

**Create a GitHub OAuth App** under *Settings → Developer settings → OAuth Apps*:

| Field | Value |
|---|---|
| Homepage URL | `http://localhost:5173` |
| Authorization callback URL | `http://localhost:3001/api/auth/github/callback` |

### Installation

```bash
# 1. Clone
git clone https://github.com/Sauravpant/Syncspace.git
cd Syncspace

# 2. Configure environment (see Configuration below)
cp server/.env.example server/.env
cp client/.env.example client/.env
cp services/intelligence/.env.example services/intelligence/.env

# 3. Start PostgreSQL and Redis
docker compose up -d postgres redis

# 4. Backend
cd server
npm install
npx prisma migrate dev
npm run dev            # http://localhost:3001

# 5. Frontend (new terminal)
cd client
npm install
npm run dev            # http://localhost:5173

# 6. Intelligence service (AI, analysis, PDF) — either in Docker...
docker compose up -d intelligence      # http://127.0.0.1:8000
# ...or locally (PDF export needs Pango, so Docker is easier on Windows/macOS)
cd services/intelligence
uv sync
uv run uvicorn app.main:app --reload --port 8000
```

### Run in production with Docker

`docker-compose.prod.yml` runs the whole stack: PostgreSQL, Redis, the intelligence service, the API server and an nginx container that serves the client and proxies `/api` and `/yjs` to the server. Only nginx publishes a port.

```bash
cp .env.example .env    # fill in PUBLIC_URL, secrets and API keys
docker compose -f docker-compose.prod.yml up -d --build
# open http://localhost:8080 (or your PUBLIC_URL)
```

The server applies pending database migrations on start-up. Point your GitHub OAuth App's callback URL at `${PUBLIC_URL}/api/auth/github/callback`; it differs from the development callback, so use a separate OAuth App for each.

---

## Configuration

In development each service reads its own `.env` file; the production compose file reads a single root `.env` (see `.env.example`). Never commit real secrets; only `.env.example` files belong in version control.

### `server/.env`

| Variable | Description | Example |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://postgres:postgres@localhost:5432/syncspace` |
| `REDIS_URL` | Redis connection string | `redis://localhost:6379` |
| `GITHUB_CLIENT_ID` | OAuth App client ID | — |
| `GITHUB_CLIENT_SECRET` | OAuth App client secret | — |
| `GITHUB_CALLBACK_URL` | OAuth callback URL | `http://localhost:3001/api/auth/github/callback` |
| `JWT_SECRET` | Secret used to sign session tokens | long random string |
| `CORS_ORIGIN` | Allowed client origin | `http://localhost:5173` |
| `INTELLIGENCE_SERVICE_URL` | Python service base URL | `http://localhost:8000` |

### `services/intelligence/.env`

| Variable | Description |
|---|---|
| `GEMINI_API_KEY` | Primary AI provider |
| `GROQ_API_KEY` | First fallback |
| `OPENROUTER_API_KEY` | Second fallback |
| `GEMINI_MODEL`, `GROQ_MODEL`, `OPENROUTER_MODEL` | Optional model overrides |

### `client/.env`

| Variable | Description | Example |
|---|---|---|
| `VITE_API_URL` | Backend HTTP base URL | `http://localhost:3001` |
| `VITE_WS_URL` | Backend WebSocket URL | `ws://localhost:3001` |

Generate a strong `JWT_SECRET` with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

---

## Project Structure

```
syncspace/
├── client/                     # React frontend
│   └── src/
│       ├── components/         # editor, dashboard, auth, ai, comments, ui
│       ├── hooks/              # useYjs, usePresence, useAI
│       ├── lib/                # API client, CRDT helpers
│       ├── providers/          # Auth, Theme, WebSocket
│       ├── pages/              # route pages
│       ├── stores/             # Zustand stores
│       └── types/
├── server/                     # Node.js backend
│   ├── src/
│   │   ├── routes/             # Express routes
│   │   ├── middleware/         # auth, rate limiting, errors
│   │   ├── services/           # business logic
│   │   ├── ws/                 # Yjs WebSocket server
│   │   └── lib/                # Prisma, Redis clients
│   └── prisma/                 # schema + migrations
├── services/
│   └── intelligence/           # Python FastAPI service
│       ├── app/
│       │   ├── routes/         # ai, analysis, export
│       │   ├── services/       # fallback chain, NLP, PDF
│       │   │   └── providers/  # Gemini, Groq, OpenRouter
│       │   └── models/         # Pydantic models
│       └── tests/
├── docker-compose.yml
└── .github/workflows/          # CI
```

---

## API Overview

All responses share one shape:

```json
{ "success": true, "data": {}, "error": null }
```

| Area | Endpoints |
|---|---|
| **Auth** | `GET /api/auth/github` · `GET /api/auth/github/callback` · `GET /api/auth/me` · `POST /api/auth/logout` |
| **Documents** | `POST /api/documents` · `GET /api/documents` · `GET` `PATCH` `DELETE /api/documents/:slug` |
| **Collaborators** | `POST /api/documents/:slug/collaborators` · `PATCH` `DELETE /api/documents/:slug/collaborators/:userId` |
| **Versions** | `GET` `POST /api/documents/:slug/versions` · `POST /api/documents/:slug/versions/:versionId/restore` |
| **Comments** | `GET` `POST /api/documents/:slug/comments` · `PATCH` `DELETE /api/documents/:slug/comments/:commentId` |
| **AI** | `POST /api/ai/complete` (Server-Sent Events stream) |
| **Import / Export** | `GET /api/documents/:slug/export?format=markdown` · `POST /api/documents/:slug/import` (raw `text/markdown` body, appended) · `GET /api/documents/:slug/export/pdf` |

Real-time sync uses the Yjs WebSocket protocol at `VITE_WS_URL`, authenticated with a short-lived token from `/api/auth/ws-token`.

---

## Development

### Common commands

| Command | Description |
|---|---|
| `docker compose up -d postgres redis` | Start databases |
| `cd server && npm run dev` | Backend in watch mode (port 3001) |
| `cd client && npm run dev` | Frontend dev server (port 5173) |
| `cd server && npx prisma migrate dev` | Apply database migrations |
| `cd server && npx prisma studio` | Browse the database |
| `cd client && npm run build` | Production build of the client |
| `cd server && npm run build` | Production build of the server |
| `cd server && npx prisma db seed` | Load sample users and documents |
| `cd services/intelligence && uv run pytest` | Python tests |
| `docker compose -f docker-compose.prod.yml up -d --build` | Full production stack on port 8080 |

CI (GitHub Actions) runs lint, type checks and builds for client and server, Ruff, mypy and pytest for the intelligence service, then builds the production images.

### Conventions

- **TypeScript strict mode** everywhere
- **Functional React components** with hooks
- **Named exports** over default exports
- **kebab-case** filenames (`document-list.tsx`, `ai-service.ts`)
- **`@/` absolute imports** in client and server
- **Conventional Commits** (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`)
- **Linting:** ESLint (server), oxlint (client), Prettier, Ruff + mypy (Python)

---

## Roadmap

- [x] Repository setup
- [x] Project scaffolding (Vite, Express, Prisma, Docker Compose)
- [x] Database schema and migrations
- [x] GitHub OAuth authentication
- [x] Document CRUD and dashboard
- [x] Tiptap editor
- [x] Real-time CRDT sync
- [x] Live cursors and presence
- [x] Version history
- [x] Inline comments and threads
- [x] Python intelligence service
- [x] AI sidebar
- [x] Sharing and access control
- [x] Markdown import / export
- [x] Theming and polish
- [x] Production Docker and CI

---

## Contributing

1. Fork the repository and create a feature branch.
2. Follow the conventions above. Run lint, type checks, and tests before you commit.
3. Use Conventional Commit messages.
4. Open a pull request with a clear description of the change and why it is needed.
