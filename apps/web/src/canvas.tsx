import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import type { CanvasLeg, CanvasTransfer, CanvasView, Gauge, Stamp } from './api.ts';
import { Alert, Check, Lock, Moon, Question, Shield, modeColor, modeIcon, modeName } from './icons.tsx';

// Every digit on this canvas is a string from the server's canvas view, which core
// formatted. Raw seconds are used only to size shapes; their labels snap to tool text.

const basisTone:Record<string,string> = {scheduled:'text-ink-2',published:'text-ink-2',observed:'text-ink-2',estimated:'text-warn',missing:'text-unknown'};

export function Provenance({basis,source,whatIf}:{basis:string|null;source:string|null;whatIf?:boolean}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-[11px] leading-4">
      {whatIf ? <span className="rounded-full bg-warn/15 px-1.5 py-px font-medium text-warn">what-if</span> : null}
      <span className={'rounded-full border border-line px-1.5 py-px ' + (basisTone[basis ?? 'missing'] ?? '')}>{basis ?? 'missing'}</span>
      {source ? <span className="text-muted">{source} · age unknown</span> : null}
    </span>
  );
}

function StampText({s,empty}:{s:Stamp|null;empty?:string}) {
  if (!s) return <span className="text-sm text-unknown">{empty ?? 'Not computed'}</span>;
  return (
    <span className={'num text-[15px] font-semibold ' + (s.whatIf ? 'text-warn' : 'text-ink')}>
      {s.clock}{s.nextDay ? <sup className="ml-0.5 rounded bg-accent-soft px-1 text-[10px] font-medium text-accent">+1 day</sup> : null}
    </span>
  );
}

// ───────── Route strip: schematic, not geographic. Segment length is not proportional to duration.
const span:Record<string,number> = {walk:74,metro:112,intercity_bus:214,local_bus:124,personal_lift:110};
const short = (name:string) => name.replace(', Punjagutta','').replace('CHRIST Central Campus ','').replace(' metro','');

export function RouteStrip({view}:{view:CanvasView}) {
  const reduce = useReducedMotion();
  const legs = view.legs;
  const pad = 44;
  let x = pad;
  const segs = legs.map(l => { const x0 = x; x += span[l.mode] ?? 80; return {l,x0,x1:x}; });
  const width = x + pad, y = 62;
  const nodes = segs.map(s => ({x:s.x0,name:short(s.l.from),time:segs.indexOf(s) === 0 ? s.l.depart : (legs[segs.indexOf(s)-1]?.arrive ?? s.l.depart)}));
  const lastLeg = legs.at(-1);
  if (lastLeg) nodes.push({x:segs.at(-1)?.x1 ?? x,name:short(lastLeg.to),time:lastLeg.arrive});
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between px-5 pt-4">
        <h2 className="text-sm font-semibold tracking-wide text-ink-2 uppercase">Door to door</h2>
        <span className="text-[11px] text-muted">Schematic line · not to scale</span>
      </div>
      <div className="scroll-thin overflow-x-auto px-2 pb-3">
        <svg viewBox={`0 0 ${width} 176`} className="h-[176px] min-w-[720px] w-full" role="img"
          aria-label={'Route from '+(legs[0]?.from ?? '')+' to '+(lastLeg?.to ?? '')+' in '+legs.length+' legs'}>
          <defs>
            {segs.filter(g => g.l.mode === 'intercity_bus').map(({l,x0,x1}) => (
              <linearGradient key={l.key} id={'night-'+l.key} gradientUnits="userSpaceOnUse" x1={x0} y1={0} x2={x1} y2={0}>
                <stop offset="0" stopColor="var(--intercity)"/><stop offset=".3" stopColor="var(--night-a)"/>
                <stop offset=".7" stopColor="var(--night-a)"/><stop offset="1" stopColor="var(--intercity)"/>
              </linearGradient>
            ))}
          </defs>
          {segs.map(({l,x0,x1},i) => {
            const night = l.mode === 'intercity_bus';
            const Icon = modeIcon[l.mode];
            return (
              <g key={l.key}>
                <motion.line x1={x0} y1={y} x2={x1} y2={y} stroke={night ? 'url(#night-'+l.key+')' : modeColor[l.mode]}
                  strokeWidth={l.mode === 'walk' ? 3 : 7} strokeLinecap="round" strokeDasharray={l.mode === 'walk' ? '2 7' : undefined}
                  initial={reduce ? false : {pathLength:0,opacity:.2}} animate={{pathLength:1,opacity:1}}
                  transition={{duration:.5,delay:reduce ? 0 : .12*i,ease:'easeOut'}}/>
                {night ? (
                  <g>
                    {[.18,.32,.5,.66,.8].map((f,k) => <circle key={k} cx={x0+(x1-x0)*f} cy={y-22-(k%2)*8} r={1.1} fill="var(--ink-2)" opacity={.55}/>) }
                    <g transform={`translate(${(x0+x1)/2-9} ${y-44})`} color="var(--warn)"><Moon width={18} height={18}/></g>
                    <text x={(x0+x1)/2} y={y+26} textAnchor="middle" className="fill-muted text-[10px]">overnight · crosses midnight</text>
                  </g>
                ) : null}
                <g transform={`translate(${(x0+x1)/2-9} ${night ? y-9 : y-30})`} color={modeColor[l.mode]}>
                  {night ? null : <Icon width={18} height={18}/>}
                </g>
                {l.locked ? <g transform={`translate(${(x0+x1)/2+14} ${y-30})`} color="var(--accent)"><Lock width={14} height={14} title="locked leg"/></g> : null}
              </g>
            );
          })}
          {nodes.map((n,i) => (
            <motion.g key={i} initial={reduce ? false : {scale:0,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{delay:reduce ? 0 : .1+.12*i,type:'spring',stiffness:420,damping:22}} style={{originX:`${n.x}px`,originY:`${y}px`}}>
              <circle cx={n.x} cy={y} r={i === 0 || i === nodes.length-1 ? 8 : 6} fill="var(--panel)" stroke="var(--ink)" strokeWidth={2.5}/>
              <line x1={n.x} y1={y+10} x2={n.x} y2={y+(i%2 ? 50 : 22)} stroke="var(--line)" strokeWidth={1}/>
              <text x={n.x} y={y+(i%2 ? 64 : 36)} textAnchor="middle" className="fill-ink-2 text-[11px]">{n.name}</text>
              <text x={n.x} y={y+(i%2 ? 80 : 52)} textAnchor="middle" className={'num text-[12px] font-semibold ' + (n.time?.whatIf ? 'fill-warn' : 'fill-ink')}>
                {n.time ? n.time.clock : '—'}{n.time?.nextDay ? <tspan dx={3} className="fill-accent text-[9px]">+1 day</tspan> : null}
              </text>
            </motion.g>
          ))}
        </svg>
      </div>
    </div>
  );
}

// ───────── Leg cards
export function LegList({legs,onLock}:{legs:readonly CanvasLeg[];onLock:(leg:CanvasLeg)=>void}) {
  return (
    <ol className="space-y-2" aria-label="Journey legs">
      {legs.map((l,i) => {
        const Icon = modeIcon[l.mode];
        return (
          <motion.li key={l.key} layout initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:.03*i}}
            className={'card flex items-stretch gap-3 p-3 ' + (l.locked ? 'ring-2 ring-accent/60' : '')}>
            <div className="flex w-9 flex-col items-center">
              <span className="grid h-9 w-9 place-items-center rounded-xl text-[18px]" style={{color:modeColor[l.mode],background:'var(--panel-2)'}}>
                <Icon title={modeName[l.mode]}/>
              </span>
              {i < legs.length-1 ? <span className="mt-1 w-px flex-1 bg-line"/> : null}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="truncate text-sm font-semibold">
                  {modeName[l.mode]}{l.service ? <span className="ml-1.5 rounded-md bg-panel-2 px-1.5 py-0.5 num text-xs">{l.service}</span> : null}
                </p>
                {l.fare ? <span className="num text-sm">{l.fare.text}<span className="ml-1 text-[11px] text-muted">indicative</span></span>
                  : <span className="text-[11px] text-muted">{l.mode === 'walk' ? 'no fare' : 'fare Unknown'}</span>}
              </div>
              <p className="truncate text-xs text-ink-2">{l.from} → {l.to}</p>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <div><p className="text-[10px] tracking-wide text-muted uppercase">Depart</p><StampText s={l.depart}/>
                  {l.depart ? <div><Provenance basis={l.depart.basis} source={l.depart.source} whatIf={l.depart.whatIf}/></div> : null}</div>
                <div><p className="text-[10px] tracking-wide text-muted uppercase">Arrive</p><StampText s={l.arrive}/>
                  {l.arrive ? <div><Provenance basis={l.arrive.basis} source={l.arrive.source} whatIf={l.arrive.whatIf}/></div> : null}</div>
              </div>
            </div>
            {l.mode !== 'walk' ? (
              <button type="button" onClick={() => onLock(l)} disabled={l.locked}
                aria-label={l.locked ? modeName[l.mode]+' leg is locked' : 'Lock the '+modeName[l.mode]+' leg (asks for confirmation)'}
                className={'self-start rounded-lg border px-2 py-1.5 text-xs transition ' +
                  (l.locked ? 'border-accent/50 bg-accent-soft text-accent' : 'border-line text-ink-2 hover:border-accent hover:text-accent')}>
                <motion.span key={String(l.locked)} initial={{rotate:l.locked ? -25 : 0,scale:l.locked ? .6 : 1}} animate={{rotate:0,scale:1}}
                  transition={{type:'spring',stiffness:500,damping:14}} className="inline-flex items-center gap-1">
                  <Lock/>{l.locked ? 'Locked' : 'Lock'}
                </motion.span>
              </button>
            ) : null}
          </motion.li>
        );
      })}
    </ol>
  );
}

// ───────── Transfer gauge and delay lab. The bar shrinks toward the cliff; values snap to tool text.
function Bar({g,row}:{g:Gauge;row:Gauge['rows'][number]|null}) {
  const reduce = useReducedMotion();
  const base = Math.max(g.slackSeconds,1);
  const left = row ? Math.max(row.slackSeconds,0) : g.slackSeconds;
  const broken = row ? row.kind === 'breaks' : g.slackSeconds < 0 || g.status === 'broken';
  const fill = broken ? 0 : left/base;
  return (
    <div className="relative h-4 w-full overflow-hidden rounded-full bg-panel-2" role="img"
      aria-label={broken ? 'Connection breaks' : 'Time to spare: '+(row ? row.slack : g.slack)}>
      <motion.div className="h-full rounded-full" style={{originX:0,background:broken ? 'var(--bad)' : g.fragile ? 'var(--warn)' : 'var(--ok)'}}
        initial={false} animate={{scaleX:broken ? 1 : Math.max(fill,.02),opacity:broken ? .25 : 1}}
        transition={reduce ? {duration:0} : broken ? {type:'spring',stiffness:700,damping:12} : {duration:.45,ease:'easeOut'}}/>
      <span className="absolute inset-y-0 right-0 w-0.5 bg-bad" title="cliff: one second past the spare time"/>
    </div>
  );
}

export function TransferCard({t,delay,adjusted}:{t:CanvasTransfer;delay:number|null;adjusted:boolean}) {
  const g = (adjusted ? t.adjusted : null) ?? t.original;
  if (!g) return null;
  const row = delay === null ? null : g.rows.find(r => r.delaySeconds === delay) ?? null;
  const broken = row?.kind === 'breaks';
  return (
    <div className="card p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{t.label}</h3>
        <div className="flex items-center gap-1.5 text-[11px]">
          {adjusted && t.adjusted ? <span className="rounded-full bg-warn/15 px-2 py-0.5 font-medium text-warn">assumed-rule adjusted</span> : null}
          {g.fragile ? <span className="inline-flex items-center gap-1 rounded-full bg-warn/15 px-2 py-0.5 font-medium text-warn"><Alert/>fragile</span>
            : <span className="inline-flex items-center gap-1 rounded-full bg-ok/15 px-2 py-0.5 font-medium text-ok"><Check/>robust</span>}
        </div>
      </div>
      <Bar g={g} row={row}/>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
        <div><dt className="text-muted">Allowance</dt><dd className="num font-medium">{g.allowance}</dd></div>
        <div><dt className="text-muted">To spare</dt>
          <AnimatePresence mode="popLayout"><motion.dd key={row?.slack ?? g.slack} initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}} exit={{opacity:0}}
            className={'num font-medium ' + (broken ? 'text-bad' : '')}>{row ? row.slack : g.slack}</motion.dd></AnimatePresence></div>
        <div><dt className="text-muted">Breaks at delay</dt><dd className="num font-medium">{g.firstBreak ?? 'Unknown'}</dd></div>
      </dl>
      <AnimatePresence>
        {row ? (
          <motion.div key={row.delaySeconds+String(broken)} initial={{opacity:0,height:0}} animate={{opacity:1,height:'auto'}} exit={{opacity:0,height:0}}
            className="overflow-hidden">
            <div className={'mt-3 rounded-lg border p-3 text-xs ' + (broken ? 'border-bad/40 bg-bad/10' : 'border-ok/30 bg-ok/10')}>
              {broken ? (
                row.continuation ? (
                  <p><span className="font-semibold text-bad">Connection breaks.</span> Next: <span className="num font-semibold">{row.continuation.route}</span> at{' '}
                    <span className="num font-semibold">{row.continuation.departure}</span>, gate about <span className="num font-semibold">{row.gate}</span>
                    {row.gateDelay ? <> ({row.gateDelay} later)</> : null}.</p>
                ) : <p><span className="font-semibold text-bad">Connection breaks.</span> No retained continuation.</p>
              ) : <p><span className="font-semibold text-ok">Holds.</span> Gate unchanged{row.gate ? <> at <span className="num font-semibold">{row.gate}</span></> : null}.</p>}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

// ───────── Score gauge with banded ceilings (blocked 25, needs evidence 60, advisories 90, admissible 100)
export function ScoreGauge({f}:{f:NonNullable<CanvasView['feasibility']>}) {
  const reduce = useReducedMotion();
  const r = 70, cx = 90, cy = 88, arc = Math.PI*r;
  const tone = f.verdict === 'blocked' ? 'var(--bad)' : f.verdict === 'admissible' ? 'var(--ok)' : 'var(--warn)';
  const words:Record<string,string> = {blocked:'Blocked',needs_evidence:'Needs evidence',admissible_with_advisories:'Admissible with advisories',
    admissible:'Admissible',no_checks:'No checks'};
  const reasons:Record<string,string> = {cutoff_unknown:'Terminal reporting cut-off unknown',no_locks:'No legs locked yet',
    lock_preserved:'Locked legs preserved',transfer_holds:'Transfer holds',transfer_missed:'Transfer missed',time_supported:'Times supported',
    disagreement_conservative_bound:'Sources disagree · later time used',acknowledged_unknown:'Unknown acknowledged'};
  return (
    <div className="card p-4">
      <h3 className="mb-1 text-sm font-semibold">Feasibility</h3>
      <div className="flex flex-wrap items-center gap-4">
        <svg viewBox="0 0 180 100" className="h-[100px] w-[180px]" role="img" aria-label={'Score '+f.score+' of 100, '+(words[f.verdict] ?? f.verdict)}>
          <path d={`M ${cx-r} ${cy} A ${r} ${r} 0 0 1 ${cx+r} ${cy}`} stroke="var(--panel-2)" strokeWidth={14} fill="none" strokeLinecap="round"/>
          {[25,60,90].map(b => { const a = Math.PI*(1-b/100); return <line key={b} x1={cx+(r-11)*Math.cos(a)} y1={cy-(r-11)*Math.sin(a)}
            x2={cx+(r+11)*Math.cos(a)} y2={cy-(r+11)*Math.sin(a)} stroke="var(--muted)" strokeWidth={1.5}/>; })}
          <motion.path d={`M ${cx-r} ${cy} A ${r} ${r} 0 0 1 ${cx+r} ${cy}`} stroke={tone} strokeWidth={14} fill="none" strokeLinecap="round"
            strokeDasharray={arc} initial={{strokeDashoffset:arc}} animate={{strokeDashoffset:arc*(1-f.score/100)}}
            transition={reduce ? {duration:0} : {duration:.9,ease:[.2,.8,.2,1]}}/>
          <text x={cx} y={cy-8} textAnchor="middle" className="num fill-ink text-[28px] font-bold">{f.score}</text>
          <text x={cx} y={cy+8} textAnchor="middle" className="fill-muted text-[9px]">of 100 · bands assumed</text>
        </svg>
        <div className="min-w-0 flex-1 text-xs">
          <p className="mb-1 text-sm font-semibold" style={{color:tone}}>{words[f.verdict] ?? f.verdict}</p>
          <p className="text-muted">Checks run <span className="num text-ink">{f.run}</span> · passed <span className="num text-ink">{f.passed}</span> · failed{' '}
            <span className="num text-ink">{f.failed}</span> · unknown <span className="num text-ink">{f.unknown}</span></p>
          <ul className="mt-2 space-y-1">
            {f.checks.map((c,i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span className={c.status === 'pass' ? 'text-ok' : c.status === 'fail' ? 'text-bad' : 'text-unknown'}>
                  {c.status === 'pass' ? <Check title="pass"/> : c.status === 'fail' ? <Alert title="fail"/> : <Question title="unknown"/>}
                </span>
                <span>{reasons[c.reason] ?? c.reason.replaceAll('_',' ')}{c.legs.length ? <span className="text-muted"> · {c.legs.join(', ')}</span> : null}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export function FareLedger({view}:{view:CanvasView}) {
  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">Fare ledger</h3>
        <span className="rounded-full border border-warn/40 bg-warn/10 px-2 py-0.5 text-[11px] font-medium text-warn">{view.fare.quality.replaceAll('_',' ')}</span>
      </div>
      <ul className="space-y-1 text-xs">
        {view.legs.filter(l => l.mode !== 'walk').map(l => (
          <li key={l.key} className="flex justify-between gap-2">
            <span className="text-ink-2">{modeName[l.mode]}{l.service ? ' · '+l.service : ''}</span>
            <span className="num">{l.fare?.text ?? 'Unknown'} <span className="text-muted">{l.fare?.basis ?? ''}</span></span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-baseline justify-between border-t border-line pt-2">
        <span className="text-xs text-muted">Indicative total</span>
        <span className="num text-lg font-bold">{view.fare.total ?? 'Unknown'}</span>
      </div>
      <p className="mt-1 text-[11px] text-muted">No checkout total is known. Walks carry no fare.{view.fare.unpriced ? ' Some legs are unpriced: this is a subtotal.' : ''}</p>
    </div>
  );
}

export function Discrepancy({d}:{d:NonNullable<CanvasView['discrepancy']>}) {
  return (
    <div className="card p-4">
      <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Alert className="text-warn"/>Sources disagree</h3>
      <div className="relative my-3 h-10">
        <div className="absolute inset-x-6 top-4 h-0.5 bg-line"/>
        <motion.div className="absolute top-4 h-0.5 bg-warn" style={{left:'24px',right:'24px',originX:0}} initial={{scaleX:0}} animate={{scaleX:1}} transition={{duration:.6}}/>
        {[{label:'operator listing',t:d.listing,pos:'left-0'},{label:'static timetable · used',t:d.timetable,pos:'right-0 text-right'}].map(m => (
          <div key={m.label} className={'absolute top-0 '+m.pos}>
            <span className="num block text-sm font-semibold">{m.t}</span>
            <span className="block text-[10px] text-muted">{m.label}</span>
          </div>
        ))}
        <span className="num absolute top-0 left-1/2 -translate-x-1/2 rounded bg-panel-2 px-1.5 text-[11px]">{d.difference}</span>
      </div>
      <p className="mt-5 text-xs text-ink-2">{d.text}</p>
    </div>
  );
}

export function Unknowns({items}:{items:readonly string[]}) {
  return (
    <div className="card flex flex-wrap items-center gap-2 p-3" aria-label="Unknown facts">
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-unknown"><Question/>Unknown</span>
      {items.map(u => <span key={u} className="rounded-full border border-dashed border-unknown/60 px-2 py-0.5 text-[11px] text-unknown">{u}</span>)}
    </div>
  );
}

export function PlanSummary({view}:{view:CanvasView}) {
  const p = view.plan;
  return (
    <div className="card relative overflow-hidden p-5">
      <div className="pointer-events-none absolute inset-0 grain opacity-60"/>
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] tracking-wider text-muted uppercase">{view.whatIf ? 'What-if plan' : 'Recorded plan'}</p>
          <p className="mt-1 text-sm text-ink-2">Arrive Kempegowda <span className={'num font-semibold ' + (view.whatIf ? 'text-warn' : 'text-ink')}>{view.arrival?.planning ?? 'Unknown'}</span>
            {' '}· ready <span className="num font-semibold text-ink">{p.ready ?? 'Unknown'}</span></p>
          <p className="mt-2 text-3xl font-bold tracking-tight">
            <span className="num">{p.service ?? '—'}</span> <span className="text-base font-medium text-muted">at</span> <span className="num">{p.departure ?? '—'}</span>
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] tracking-wider text-muted uppercase">Gate</p>
          <motion.p key={p.gate} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} className="num text-4xl font-bold text-accent">{p.gate ?? '—'}</motion.p>
          {p.backup ? <p className="text-xs text-muted">Backup <span className="num text-ink-2">{p.backup.service} · {p.backup.departure}</span></p> : null}
        </div>
      </div>
      {view.comparison ? <p className="relative mt-3 rounded-lg bg-warn/10 p-2 text-xs text-ink-2">{view.comparison}</p> : null}
      <p className="relative mt-3 flex items-center gap-1.5 text-xs text-muted"><Shield className="text-accent"/>{view.connectionText}</p>
    </div>
  );
}

export function DelayLab({view,delay,setDelay,adjusted}:{view:CanvasView;delay:number|null;setDelay:(d:number|null)=>void;adjusted:boolean}) {
  const [which,setWhich] = useState(1);
  const t = view.transfers[which] ?? view.transfers[0];
  const rows = t?.original?.rows ?? [];
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-1 text-sm font-semibold">Delay lab</h3>
        <div role="radiogroup" aria-label="Transfer" className="flex flex-wrap rounded-lg border border-line p-0.5 text-xs">
          {view.transfers.map((x,i) => (
            <button key={x.key} role="radio" aria-checked={i === which} onClick={() => setWhich(i)}
              className={'rounded-md px-2 py-1 ' + (i === which ? 'bg-panel-2 font-semibold' : 'text-muted')}>{x.label}</button>
          ))}
        </div>
        <div role="radiogroup" aria-label="Delay before the transfer" className="flex flex-wrap gap-1 text-xs">
          <button role="radio" aria-checked={delay === null} onClick={() => setDelay(null)}
            className={'rounded-full border px-2.5 py-1 ' + (delay === null ? 'border-accent bg-accent-soft text-accent' : 'border-line')}>On time</button>
          {rows.map(r => (
            <button key={r.delaySeconds} role="radio" aria-checked={delay === r.delaySeconds} onClick={() => setDelay(r.delaySeconds)}
              className={'num rounded-full border px-2.5 py-1 ' + (delay === r.delaySeconds ? 'border-accent bg-accent-soft text-accent' : 'border-line')}>+{r.delay}</button>
          ))}
        </div>
      </div>
      {t ? <TransferCard t={t} delay={delay} adjusted={adjusted}/> : null}
    </div>
  );
}
