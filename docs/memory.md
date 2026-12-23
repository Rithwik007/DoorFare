# Memory

DoorFare can remember two travel preferences: the **buffers** (standard or extra time) and the **walking pace** (standard or slower). Nothing else is ever remembered. Memory stays off until the traveller ticks "Remember buffers and walking pace" under **More options**, and **Forget me** deletes everything. The rules are in decisions [0011](decisions/0011-experiential-memory.md) and [0028](decisions/0028-memory-port-and-preferences.md).

## Modes

| Setting | Where preferences live |
|---|---|
| *(default)* | Local file store on the server: `data/state/memory.json`, plus the private registry `data/state/memory-owners.json` (git-ignored) |
| `DOORFARE_DATA_DIR=<folder>` | The same files in another folder (use a persistent disk on a host) |
| `HINDSIGHT_URL=http://127.0.0.1:8888` | A Hindsight server; the registry still stays local |
| `DOORFARE_MEMORY=off` | Memory off; the page says "No memory used" |

On a free Render instance the disk is wiped on every redeploy, so remembered preferences last until the next deploy. That is acceptable for two labels.

## Running Hindsight locally (trial done 23 December 2026)

This setup has been tested on Windows 11: Python 3.14, `hindsight-api` 1.3.3, embedded database and Gemini as Hindsight's own model.

1. **Install.** The pinned package pulls in PyTorch and transformers, several GB in total. On a machine with Avast, pause its HTTPS scanning for the install and the first run: it breaks pip's downloads and the model downloads.
   ```powershell
   py -3.14 -m venv $env:USERPROFILE\hindsight-venv
   & $env:USERPROFILE\hindsight-venv\Scripts\python.exe -m pip install hindsight-api==1.3.3
   ```
2. **Start Hindsight on loopback only.** It uses the same Gemini key as `.env`.
   ```powershell
   $env:HINDSIGHT_API_LLM_PROVIDER = 'gemini'; $env:HINDSIGHT_API_LLM_MODEL = 'gemini-3.5-flash-lite'
   $key = (Get-Content .env | Select-String '^LLM_API_KEY').Line.Split('=',2)[1]; $env:HINDSIGHT_API_LLM_API_KEY = $key
   & $env:USERPROFILE\hindsight-venv\Scripts\hindsight-api.exe --host 127.0.0.1 --port 8888
   ```
   The first start downloads small embedding and reranking models, which takes about 90 s.
3. **Check the connector.** Run `$env:HINDSIGHT_URL='http://127.0.0.1:8888'; node tools/hindsight-trial.mts`.
4. **Start DoorFare with Hindsight.** Run `$env:HINDSIGHT_URL='http://127.0.0.1:8888'; node --env-file=.env apps/api/src/server.mts`. The startup line says `memory: hindsight`.

**Trial result:**
- The retain, recall and delete paths in `apps/api/src/hindsight.ts` matched the running server.
- Both labels came back with their exact metadata.
- Hindsight also returned one derived item without DoorFare's metadata. The strict reader ignored it, as designed.
- "Forget me" deleted the bank and the recall that followed was empty.

**What Hindsight's own model sees:** only DoorFare's fixed preference sentences, sent to Gemini for fact extraction.
