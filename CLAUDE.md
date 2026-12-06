# SyncSpace — Real-time Collaborative Workspace

## Project Overview
SyncSpace is a real-time collaborative document workspace featuring CRDT-based sync, live cursors, AI-powered writing assistance, and a full auth/dashboard experience. Think "Notion meets Google Docs" — lightweight, fast, dev-friendly.

## Tech Stack
- **Frontend:** React 18 + TypeScript, Vite, Tailwind CSS, Tiptap (rich text), Yjs (CRDT)
- **Backend:** Node.js + Express, ws (WebSocket), y-websocket, Prisma ORM
- **Database:** PostgreSQL (documents, users, versions), Redis (presence, pub/sub, rate limiting)
- **Auth:** GitHub OAuth 2.0 (passport-github2), JWT sessions
- **AI/NLP Service:** Python 3.12 + FastAPI, spaCy, textstat, scikit-learn, WeasyPrint
- **AI Providers:** Gemini (primary) → Groq (fallback) → OpenRouter (fallback)
- **DevOps:** Docker Compose, GitHub Actions CI, ESLint + Prettier, Ruff (Python)

## Project Structure
```
syncspace/
├── client/                  # React frontend
│   ├── src/
│   │   ├── components/      # UI components
│   │   │   ├── editor/      # Tiptap editor, toolbar, cursors
│   │   │   ├── dashboard/   # Document list, sidebar
│   │   │   ├── auth/        # Login, OAuth callback
│   │   │   ├── ai/          # AI sidebar, suggestion panel
│   │   │   ├── comments/    # Inline comments, threads
│   │   │   └── ui/          # Shared UI primitives
│   │   ├── hooks/           # Custom hooks (useYjs, usePresence, useAI)
│   │   ├── lib/             # Utilities, API client, CRDT helpers
│   │   ├── providers/       # Context providers (Auth, Theme, WebSocket)
│   │   ├── pages/           # Route pages
│   │   ├── stores/          # Zustand stores
│   │   └── types/           # TypeScript types
│   └── public/
├── server/                  # Node.js backend
│   ├── src/
│   │   ├── routes/          # Express route handlers
│   │   ├── middleware/       # Auth, rate limiting, error handling
│   │   ├── services/        # Business logic (ai, document, version)
│   │   ├── ws/              # WebSocket handlers, Yjs server
│   │   ├── lib/             # DB client, Redis client, utils
│   │   └── types/           # TypeScript types
│   └── prisma/
│       ├── schema.prisma
│       └── migrations/
├── services/
│   └── intelligence/        # Python FastAPI service
│       ├── app/
│       │   ├── routes/      # AI, analysis, export endpoints
│       │   ├── services/    # AI fallback chain, NLP, PDF
│       │   │   └── providers/  # Gemini, Groq, OpenRouter
│       │   ├── models/      # Pydantic models
│       │   └── utils/       # Text processing helpers
│       ├── tests/
│       ├── pyproject.toml
│       └── Dockerfile
├── docs/                    # Project documentation
├── docker-compose.yml
├── .github/workflows/       # CI pipeline
└── CLAUDE.md
```

## Coding Conventions
- **TypeScript strict mode** everywhere — no `any` unless absolutely necessary
- **Functional components** only, hooks for all logic
- **Named exports** over default exports
- **Error handling:** every async operation wrapped in try/catch, user-facing errors via toast
- **Naming:** camelCase for variables/functions, PascalCase for components/types, SCREAMING_SNAKE for constants
- **Files:** kebab-case filenames (e.g., `document-list.tsx`, `ai-service.ts`)
- **Imports:** absolute imports via `@/` alias for both client and server
- **API responses:** `{ success: boolean, data?: T, error?: string }`
- **Git:** conventional commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`)

## Build Order (follow this sequence)
1. Project scaffolding (Vite + Express + Prisma + Docker Compose)
2. Database schema + migrations
3. GitHub OAuth auth flow
4. Document CRUD API + dashboard UI
5. Tiptap editor with basic formatting
6. Yjs integration (CRDT sync over WebSocket)
7. Live cursors + presence awareness
8. Version history (snapshots + diff view)
9. Inline comments + threads
10. AI sidebar (Gemini → Groq → OpenRouter fallback chain)
11. Markdown import/export
12. Dark/light theme
13. Rate limiting + error boundaries
14. Docker Compose production config
15. GitHub Actions CI pipeline
16. Polish: loading states, empty states, responsive, error pages

## Environment Variables
```env
# Server
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/syncspace
REDIS_URL=redis://localhost:6379
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITHUB_CALLBACK_URL=http://localhost:3001/api/auth/github/callback
JWT_SECRET=
CORS_ORIGIN=http://localhost:5173

# AI (fallback chain: Gemini → Groq → OpenRouter)
GEMINI_API_KEY=
GROQ_API_KEY=
OPENROUTER_API_KEY=

# Client
VITE_API_URL=http://localhost:3001
VITE_WS_URL=ws://localhost:3001
```

## Key Decisions
- **Yjs over Automerge:** better ecosystem, Tiptap integration via y-prosemirror, smaller bundle
- **Tiptap over Monaco:** rich text focus (not code), better collab support, extensible
- **ws over Socket.IO:** lighter, y-websocket uses raw ws, no need for Socket.IO's overhead
- **Zustand over Redux:** minimal boilerplate, works great with Yjs awareness
- **JWT over sessions:** stateless, works across WebSocket and HTTP, simple
- **Prisma over raw SQL:** type-safe, great DX, migrations built-in

## Commands
```bash
# Development
docker-compose up -d postgres redis    # Start databases
cd server && npm run dev               # Start backend (port 3001)
cd client && npm run dev               # Start frontend (port 5173)

# Database
cd server && npx prisma migrate dev    # Run migrations
cd server && npx prisma studio         # Open Prisma Studio

# Build
cd client && npm run build
cd server && npm run build

# Full stack (Docker)
docker-compose up --build
```
