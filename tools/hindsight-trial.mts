// Manual Hindsight trial (decisions 0011 and 0028). NOT a test: it talks to a running local
// Hindsight server. Usage: start Hindsight on 127.0.0.1:8888 (docs/memory.md), then
// run with HINDSIGHT_URL set to the local Hindsight server (loopback, port 8888; see docs/memory.md):
//   node tools/hindsight-trial.mts
import { randomBytes } from 'node:crypto';
import { createMemory, localRegistry } from '../packages/agent-orchestrator/src/index.ts';
import { hindsightPort, readHindsight } from '../apps/api/src/hindsight.ts';

const cfg = readHindsight(process.env);
if (!cfg.ok || !cfg.value) { console.error('Set HINDSIGHT_URL (loopback or HTTPS).'); process.exit(2); }
const port = hindsightPort(cfg.value, globalThis.fetch, 120_000);
const registry = localRegistry();
const memory = createMemory(port, registry, () => 'b_trial_'+randomBytes(8).toString('hex'));
const owner = 'm_trial_owner_000001';
const show = (step:string, v:unknown) => console.log(step.padEnd(34)+JSON.stringify(v));

show('read before consent', await memory.read(owner));
show('consent on', memory.setConsent(owner,true));
show('remember walking pace slower', await memory.write(owner,'walking_speed','slower'));
show('remember buffers extra', await memory.write(owner,'transfer_buffer','extra'));
// Hindsight extracts facts with its own model; give it a moment to index.
for (let i = 0; i < 6; i++) {
  const state = await memory.read(owner);
  show('read '+(i+1), state);
  if (state.used && Object.keys(state.preferences).length === 2) break;
  await new Promise(r => setTimeout(r,10_000));
}
const raw = await port.recall(registry.get(owner)?.bank ?? '');
const results = (raw as {results?:{text?:string;metadata?:Record<string,string>}[]}).results ?? [];
console.log('raw recall: '+results.length+' results; with DoorFare metadata: '+results.filter(r => r.metadata?.doorfare_key).length);
for (const r of results.slice(0,6)) console.log('  · '+(r.text ?? '').slice(0,90)+' '+JSON.stringify(r.metadata ?? {}));
show('forget me', await memory.forget(owner));
show('read after forget', await memory.read(owner));
