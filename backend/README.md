# Astra AI Backend

Express 5 + Mongoose API powering authentication, conversation persistence, and LangGraph AI streaming via OpenRouter.

## Setup

Requires Node.js 20+, MongoDB, and an OpenRouter API key. From `backend/`:

```sh
npm install
cp .env.example .env
npm run dev
```

Set distinct random values (32+ characters) for `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET`, and configure `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` in `.env`. The API listens on port `5001` by default. Start the Vite client separately from `../frontend`; its `/api` proxy forwards to this server.

## Routes

### Auth (`/api/auth`)

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/register` | Validate and create an account; return access token and public user; set refresh cookie. |
| `POST` | `/login` | Verify credentials; return access token and public user; set refresh cookie. |
| `POST` | `/refresh` | Verify cookie and persisted token, rotate the token pair, and reset cookie. |
| `POST` | `/logout` | Invalidate the persisted refresh token and clear the cookie. |
| `GET` | `/me` | Return the public user for a valid bearer access token. |

### Chat (`/api/chat`)

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/` | Persist user message, run the LangGraph OpenRouter agent with context tools, and stream SSE tokens. |
| `GET` | `/` | List conversations owned by the authenticated user. |
| `GET` | `/:conversation/messages` | Fetch user and assistant messages for a conversation owned by the user. |

## AI Configuration (OpenRouter)

- `OPENROUTER_API_KEY`: Required API key for `https://openrouter.ai/api/v1`.
- `OPENROUTER_MODEL`: Required OpenRouter model identifier for main chat generation (for example `baidu/ernie-5.5-flash-preview:free`).
- `OPENROUTER_TITLE_MODEL`: Required OpenRouter model identifier for conversation title generation (for example `liquid/lfm-3-1.7b:free`). Does not fall back to `OPENROUTER_MODEL`; if unset or failing, a sanitized fallback title is used.
- `OPENROUTER_MODEL_ALLOW_LIST`: Optional comma-separated allow-list enforced by `User`, `Conversation`, and `Message` schemas.
