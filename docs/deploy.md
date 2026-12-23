# Deploying DoorFare on Render

The repository has a Render Blueprint (`render.yaml`) and a `Dockerfile`. The image never contains `data/`, `.env` or `research/` (see `.dockerignore`). Everything private reaches the server only through Render's dashboard.

## 1. Make the memory database (free Neon Postgres)

Self-hosted Hindsight is free (MIT), but it needs a PostgreSQL database with pgvector that survives restarts. Render's free plan has no persistent disk, so the database lives on Neon's free plan.

1. Sign up at neon.tech and create a project (any region; Singapore is closest to India).
2. In the project's SQL Editor run `CREATE EXTENSION IF NOT EXISTS vector;`
3. Copy the connection string (`postgresql://...?sslmode=require`). It goes into Render in the next step.

## 2. Create the services

1. Sign in at render.com with GitHub.
2. **New → Blueprint**, pick the DoorFare repository and apply. It creates two free services:
   - `doorfare`: the app.
   - `doorfare-memory`: self-hosted Hindsight, slim image.

   Render generates `DOORFARE_MEMORY_SECRET` and the Hindsight access key itself, and shares that key with `doorfare`.
3. When Render asks for the `sync: false` values:

| Service | Variable | Value |
|---|---|---|
| doorfare | `LLM_PROVIDER` | `gemini` (empty = built-in rule interpreter) |
| doorfare | `LLM_API_KEY` | your Gemini key |
| doorfare | `HINDSIGHT_URL` | leave empty for now |
| doorfare-memory | `HINDSIGHT_API_DATABASE_URL` | the Neon connection string |
| doorfare-memory | `HINDSIGHT_API_LLM_API_KEY` | your Gemini key (Hindsight uses it for extraction and embeddings) |

4. When `doorfare-memory` is live, copy its URL (`https://doorfare-memory-xxxx.onrender.com`). Set it as `HINDSIGHT_URL` on `doorfare` and save; that service redeploys.

Type keys into Render's dashboard yourself. Never commit them or paste them into chat.

## 3. Turn on GPS (secret files)

The stop files contain stop positions, so they are never committed (decision 0009). Pack them on this laptop:

```powershell
node tools/pack-stopfile.mts hyderabad bmtc
```

This writes `data/stops/hyderabad.json.gz.b64` and `data/stops/bmtc.json.gz.b64`, about 115 KB and 195 KB.

In Render, open the service, then **Environment → Secret Files → Add Secret File**, and add one file for each city:
- **Filename:** exactly `hyderabad.json.gz.b64` (then `bmtc.json.gz.b64`).
- **Contents:** open the file in Notepad and paste all of its text.

Save, then redeploy. The start-up log line should end with `gps stops: hyderabad, bmtc`. The files appear at `/etc/secrets`, which `DOORFARE_STOPS_DIR` already points to.

## 4. How memory behaves online (decision 0033)

- **Locked to DoorFare.** Every request to `doorfare-memory` must carry the shared key; without it Hindsight answers 401. Checked locally with the same settings on 23 December 2026.
- **What Hindsight holds.** It stores only the two closed preference labels, under bank aliases derived from `DOORFARE_MEMORY_SECRET`.
  - After a restart, a browser that had memory on sends its consent again and gets its preferences back.
  - Do not change that secret after people have used memory, or their banks can no longer be found.
- **Waking up.** Both free services sleep when idle. The first memory call after a sleep can time out while Hindsight wakes (about a minute). The page then says "No memory used", and the plan itself is unaffected. Reload a minute later.
- **Tight on memory.** The slim image's stated minimum is 512 MB, exactly what the free plan gives. If `doorfare-memory` keeps restarting, it needs a paid instance or must be switched off: clear `HINDSIGHT_URL` and the built-in store takes over.
- **Image version.** The image tag is `latest-slim`. The local trial used Hindsight 1.3.3, so if a later version changes its API, pin a version tag in `render.yaml`.
- **Gemini free tier.** Each saved preference costs one extraction call and one embedding call. Rate limits on the free tier can make a save fail, and the page then keeps the choice for that plan only.

## 5. Check the deployment

1. Open `https://<your-service>.onrender.com/api/health`. It should answer `{"ok":true,...}`. The first request after a sleep can take about a minute.
2. On your phone, open the site and plan a night on **Plan your night**.
3. **GPS:** on **Tonight**, tap **Use my location while this page is open** and allow location. The browser asks because the site is HTTPS.
4. **Offline:** turn on airplane mode, close the tab, open the site again. It should show **Offline · saved plan** with the same times.
5. **Memory:** switch on **Remember these preferences**, then reload. The note should say **From memory**.

## Limits on the free plan

- **Sleep.** The instance sleeps when idle, and the next request waits for it to start.
- **Sessions reset.** Sessions (SQLite) start empty after a sleep. The plan saved on the device still opens.
- **Live buses.** Travel asks maps.reclaim.city for APSRTC and TGSRTC trip progress while someone has a plan open. Set `DOORFARE_LIVE=off` to stop that. All other times are scheduled, and boarding is never verified.

## 6. Optional: the page on Vercel (decision 0035)

The Render service sleeps when idle, so a cold visit shows Render's wake-up screen. Vercel can serve the page instead, so it opens at once; API calls are forwarded to Render.

1. Sign in at vercel.com with GitHub → **Add New → Project** → import the DoorFare repository.
2. Leave every setting as detected. `vercel.json` sets the install command, build command and output folder. Add no environment variables: the page holds no secrets.
3. Deploy. Open the `*.vercel.app` address it gives you.

If the Render service name ever changes, update the destination in `vercel.json`.
