# Apps

- `api/` — Node workspace server (Task 23). `createApp` is the transport-free API boundary over the orchestrator's conversation and canvas; `server.mts` binds it to `127.0.0.1` (default port 8787) and serves `web/dist`. Provider selection in `config.ts` (decision 0010, 0023); Chat Completions adapter in `openai.ts`.
- `web/` — React + Vite + Tailwind + Motion split workspace (Task 24): copilot on the left, journey canvas on the right. It requests only its own `/api` and never formats a time or amount itself.

Run: `npm.cmd run workspace` (builds the web app, starts the server). Dev mode: `npm.cmd run serve` and, in a second terminal, `npm.cmd run dev:web` (Vite on 5173 proxies `/api`).

## Deploy

The repository ships compiled timetables (`timetables/*.json.gz`, no coordinates; see `timetables/NOTICE.md`), so a deployment needs no data setup (decision 0026).

**Render (simplest):** push to GitHub, then on render.com choose *New + → Blueprint*, pick this repository; `render.yaml` creates the service. Add `LLM_PROVIDER` and `LLM_API_KEY` in the dashboard if you want an AI copilot.

**Any Docker host:**

```powershell
docker build -t doorfare .
docker run -p 8787:8787 -e LLM_PROVIDER=groq -e LLM_API_KEY=your-key doorfare
```

**Plain Node 24 host:** build `npm ci --ignore-scripts && npm run build:web`, start `npm start`, set `HOST=0.0.0.0`.

Health check: `GET /api/health`. Sessions live in memory: run one instance. Update timetables by recompiling (docs/timetables.md), running `node tools/pack-timetables.mts` and committing the packs.
