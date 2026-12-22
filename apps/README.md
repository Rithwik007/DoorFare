# Apps

- `api/` — Node workspace server (Task 23). `createApp` is the transport-free API boundary over the orchestrator's conversation and canvas; `server.mts` binds it to `127.0.0.1` (default port 8787) and serves `web/dist`. Provider selection in `config.ts` (decision 0010, 0023); Chat Completions adapter in `openai.ts`.
- `web/` — React + Vite + Tailwind + Motion split workspace (Task 24): copilot on the left, journey canvas on the right. It requests only its own `/api` and never formats a time or amount itself.

Run: `npm.cmd run workspace` (builds the web app, starts the server). Dev mode: `npm.cmd run serve` and, in a second terminal, `npm.cmd run dev:web` (Vite on 5173 proxies `/api`).

## Deploy

Any Node 24 host (Render, Railway, Fly.io, a VM):

1. Build command: `npm ci --ignore-scripts && npm run build:web`
2. Start command: `npm start`
3. Environment: `HOST=0.0.0.0`, `PORT` (usually set by the platform), and optionally `LLM_PROVIDER` + `LLM_API_KEY`.

Sessions live in memory, so run a single instance. Note that the repository includes the private research evidence; review what you publish (decision 0009).
