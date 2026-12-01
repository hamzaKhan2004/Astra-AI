# Astra AI

Full-stack AI chat workspace built with an Express/MongoDB backend, LangGraph agent orchestration via OpenRouter, and a React + Vite frontend. Features JWT access tokens, rotating httpOnly refresh tokens persisted in MongoDB, per-user long-term memory contexts, and Server-Sent Events (SSE) token streaming.

## Technology Stack

- **Frontend**: React 19, Vite 8, Tailwind CSS v4, Redux Toolkit, React Router v7, Axios (Fetch adapter for SSE), `react-markdown`, `remark-gfm`, `react-syntax-highlighter`, `lucide-react`
- **Backend**: Node.js (ESM, `>=20`), Express 5, Mongoose (MongoDB), `express-validator`, JWT + bcryptjs, `morgan`, `cookie-parser`
- **AI Orchestration**: LangChain (`langchain`, `@langchain/core`, `@langchain/openai`), `@langchain/langgraph`, OpenRouter Chat Completions API (`https://openrouter.ai/api/v1`)

## Architecture Overview

- **Backend (`backend/src`)**
  - `server.js` / `app.js`: Express app setup, MongoDB connection, `/api` routing, 404 & centralized error handling.
  - `config/env.js`: Environment validation and frozen config (`MONGO_URI`, JWT secrets, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, etc.).
  - `routes/` & `controller/`:
    - `/api/auth`: Account registration, login, token refresh rotation, logout, and profile (`/me`).
    - `/api/chat`: Conversation listing (`GET /`), message history (`GET /:conversation/messages`), and SSE streaming chat (`POST /`).
  - `service/AI/`:
    - `openrouter.client.js`: Shared OpenRouter `ChatOpenAI` factory and HTTP/rate-limit/config error mapper.
    - `graph/main.graph.js`: LangGraph `StateGraph` (`LLMNode` ↔ `ToolNode`) streaming assistant tokens and invoking user context tools (`upsertContext`, `readContext`).
    - `title.agent.js`: Generates concise 3–6 word Title Case titles for new conversations.
    - `prompts/system.prompt.js`: Astra AI system prompt with injected user context names.
  - `models/` & `DAO/`: Mongoose schemas and data access helpers for `User`, `Session`, `Conversation`, `Message`, and `Context`.
- **Frontend (`frontend/src`)**
  - `api/`: Axios client with automatic refresh-token retry (`client.js`), auth endpoints (`authApi.js`), and SSE stream reader (`conversationApi.js`).
  - `state/`: Redux Toolkit store (`store.js`), `authSlice.js`, and `conversationSlice.js`.
  - `hooks/`: `useAuth.js` hook.
  - `ui/`: `AuthPage.jsx`, `DashboardPage.jsx`, `MarkdownMessage.jsx`, `MarkdownCodeBlock.jsx`, `Brand.jsx`, and route guards.

## Prerequisites

- **Node.js** 20 or newer
- **MongoDB** running locally or accessible via `MONGO_URI`
- **OpenRouter API Key** from [openrouter.ai](https://openrouter.ai/)

## Installation

Install dependencies for both backend and frontend:

```sh
cd backend
npm install

cd ../frontend
npm install
```

## Environment Setup

Create `backend/.env` from `backend/.env.example`:

```sh
cd backend
cp .env.example .env
```

Configure the required variables in `backend/.env`:

| Variable | Required | Description |
| --- | --- | --- |
| `MONGO_URI` | Yes | MongoDB connection URI (e.g. `mongodb://127.0.0.1:27017/astra_ai`) |
| `PORT` | No | Backend HTTP port (default: `5001`) |
| `NODE_ENV` | No | `development` or `production` (default: `development`) |
| `ACCESS_TOKEN_SECRET` | Yes | Random secret (minimum 32 characters) for access JWTs |
| `REFRESH_TOKEN_SECRET` | Yes | Distinct random secret (minimum 32 characters) for refresh JWTs |
| `REFRESH_TOKEN_TTL` | No | Refresh token lifetime in seconds (default: `604800`, 7 days) |
| `OPENROUTER_API_KEY` | Yes | Your OpenRouter API key (kept strictly on the backend) |
| `OPENROUTER_MODEL` | Yes | OpenRouter model identifier for main chat generation (e.g. `baidu/ernie-5.5-flash-preview:free`) |
| `OPENROUTER_TITLE_MODEL` | Yes | OpenRouter model identifier for conversation title generation (e.g. `liquid/lfm-3-1.7b:free`) |
| `OPENROUTER_MODEL_ALLOW_LIST` | No | Optional comma-separated allow-list of OpenRouter model IDs enforced by Mongoose |
| `OPENROUTER_BASE_URL` | No | OpenRouter API base URL (default: `https://openrouter.ai/api/v1`) |
| `OPENROUTER_SITE_URL` | No | Optional `HTTP-Referer` header sent to OpenRouter |
| `OPENROUTER_APP_NAME` | No | Optional `X-Title` header sent to OpenRouter (default: `Astra AI`) |

> **Security**: Never commit `backend/.env` or expose `OPENROUTER_API_KEY` in frontend code. Replace both example JWT secrets before any deployment.

## Local Development Commands

Run the backend and frontend in two separate terminals:

**Terminal 1 — Backend API (`http://localhost:5001`)**

```sh
cd backend
npm run dev
```

**Terminal 2 — Frontend Vite Dev Server (`http://localhost:5173`)**

```sh
cd frontend
npm run dev
```

The Vite dev server proxies `/api` requests to `http://localhost:5001` (override with `VITE_API_PROXY_TARGET` in `frontend/.env.local` if needed).

### Other Scripts

- **Backend production start**: `cd backend && npm start`
- **Frontend lint**: `cd frontend && npm run lint`
- **Frontend production build**: `cd frontend && npm run build`

## OpenRouter Notes & Known Limitations

- **Dual-model independence**: `OPENROUTER_MODEL` drives streaming chat responses and tool calls in `main.graph.js`, while `OPENROUTER_TITLE_MODEL` drives conversation title generation in `title.agent.js`. If a model rejects tool-calling or structured-output parameters, `main.graph.js` automatically retries without bound tools and `title.agent.js` falls back to plain completion or a sanitized fallback title so conversations are never lost.
- **No automated test suite**: Neither `backend` nor `frontend` currently defines an automated unit/integration test runner in `package.json`.
