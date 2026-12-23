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

## Manual Hindsight trial (not done yet)

This needs Python 3.11 or later and a local model. The pinned package pulls in PyTorch and transformers, several GB in total.

```powershell
py -3.14 -m venv $env:USERPROFILE\hindsight-venv
& $env:USERPROFILE\hindsight-venv\Scripts\python.exe -m pip install hindsight-api==1.3.3
$env:HINDSIGHT_API_LLM_PROVIDER = 'ollama'   # after installing Ollama and pulling a model
& $env:USERPROFILE\hindsight-venv\Scripts\hindsight-api.exe
```

Then start DoorFare with `HINDSIGHT_URL` set to the address the server prints, tick **Remember**, reload the page, and check:

1. The form shows **From memory** with the same choices.
2. **Forget me** removes the bank.

If either fails, the adapter's paths or Hindsight's handling of metadata differ from the docs. Fix `apps/api/src/hindsight.ts` and record the change.
