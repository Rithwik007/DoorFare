# Apps

- `api/` — Node workspace server (Task 23). `createApp` is the transport-free API boundary over the orchestrator's conversation and canvas; `server.mts` binds it to `127.0.0.1` (default port 8787) and serves `web/dist`. Provider selection in `config.ts` (decision 0010, 0023); Chat Completions adapter in `openai.ts`.
- `web/` — React + Vite + Tailwind + Motion split workspace (Task 24): copilot on the left, journey canvas on the right. It requests only its own `/api` and never formats a time or amount itself.

Run: `npm.cmd run workspace` (builds the web app, starts the server). Dev mode: `npm.cmd run serve` and, in a second terminal, `npm.cmd run dev:web` (Vite on 5173 proxies `/api`).
