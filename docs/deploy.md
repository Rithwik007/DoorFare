# Deploying DoorFare on Render

The repository has a Render Blueprint (`render.yaml`) and a `Dockerfile`. The image never contains `data/`, `.env` or `research/` (see `.dockerignore`). Everything private reaches the server only through Render's dashboard.

## 1. Create the service

1. Sign in at render.com with GitHub.
2. **New → Blueprint**, pick the DoorFare repository and apply. Render builds the Docker image and generates `DOORFARE_MEMORY_SECRET` by itself.
3. When it asks for the `sync: false` values, fill in only those you want:

| Variable | Value | Effect if left empty |
|---|---|---|
| `LLM_PROVIDER` | `gemini` | Built-in rule interpreter, no model |
| `LLM_API_KEY` | your Gemini key | Same as above |
| `HINDSIGHT_URL` | `https://api.hindsight.ai` | Built-in memory store, forgotten whenever the free instance sleeps |
| `HINDSIGHT_API_KEY` | your Hindsight Cloud key | Same as above |

Type keys into Render's dashboard yourself. Never commit them or paste them into chat.

## 2. Turn on GPS (secret files)

The stop files contain stop positions, so they are never committed (decision 0009). Pack them on this laptop:

```powershell
node tools/pack-stopfile.mts hyderabad bmtc
```

This writes `data/stops/hyderabad.json.gz.b64` and `data/stops/bmtc.json.gz.b64`, about 115 KB and 195 KB.

In Render, open the service, then **Environment → Secret Files → Add Secret File**, and add one file for each city:
- **Filename:** exactly `hyderabad.json.gz.b64` (then `bmtc.json.gz.b64`).
- **Contents:** open the file in Notepad and paste all of its text.

Save, then redeploy. The start-up log line should end with `gps stops: hyderabad, bmtc`. The files appear at `/etc/secrets`, which `DOORFARE_STOPS_DIR` already points to.

## 3. Memory (decision 0033)

- **With Hindsight Cloud.** Preferences stay in your Hindsight Cloud account, under bank aliases derived from the server secret.
  - After a restart, a browser that had memory on sends its consent again and gets its preferences back.
  - Cloud is prepaid credit billed per use. Check the billing page before relying on it.
- **Without Hindsight Cloud.** The built-in store works until the free instance sleeps (about 15 idle minutes), then starts empty.
- **Keep the secret.** Do not change `DOORFARE_MEMORY_SECRET` after people have used memory, or their banks can no longer be found.

## 4. Check the deployment

1. Open `https://<your-service>.onrender.com/api/health`. It should answer `{"ok":true,...}`. The first request after a sleep can take about a minute.
2. On your phone, open the site and plan a night on **Plan your night**.
3. **GPS:** on **Tonight**, tap **Use my location while this page is open** and allow location. The browser asks because the site is HTTPS.
4. **Offline:** turn on airplane mode, close the tab, open the site again. It should show **Offline · saved plan** with the same times.
5. **Memory:** switch on **Remember these preferences**, then reload. The note should say **From memory**.

## Limits on the free plan

- **Sleep.** The instance sleeps when idle, and the next request waits for it to start.
- **Sessions reset.** Sessions (SQLite) start empty after a sleep. The plan saved on the device still opens.
- **No live data.** Times are scheduled timetables, not live, and boarding is never verified.
