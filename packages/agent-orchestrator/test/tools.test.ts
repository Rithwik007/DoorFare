import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  applyCommand, assembleSample, explainPlan, newSession, parseSample, plan, replayView
} from '@doorfare/core';
import type { Result } from '@doorfare/core';
import {
  constraintNames, continuationCodes, delayKinds, feasibilityReasons, feasibilityVerdicts, simulateDelays
} from '@doorfare/reality-checker';
import {
  callTool, catalogue, createContext, discardDraft, failureCodes, inputSchemas, outputSchemas,
  pending, sets, withSession
} from '../src/index.ts';
import type { ToolName, ToolContext } from '../src/index.ts';

function must<T>(r: Result<T,string>) {
  if (!r.ok) assert.fail(r.error);
  return r.value;
}
const sample = must(parseSample(JSON.parse(readFileSync(new URL('../../../sample/doorfare-sample.json',import.meta.url),'utf8'))));
const journeyId = 'journey:recorded', owner = 'owner_one', sessionId = 'session_one';
const recorded = must(assembleSample(sample,journeyId,'request:initial'));
const conditions = [{kind:'luggage',label:'carried'},{kind:'weather',label:'rain'},
  {kind:'late_night',enabled:true},{kind:'pace',multiplier:[11,10]}];
const context = (session = newSession()) => createContext(sample,{owner,sessionId,journeyId,session});
const wire = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

function clean(value: unknown) {
  if (typeof value === 'string') assert.doesNotMatch(value, /-?\d+\.\d+\s*[, ]\s*-?\d+\.\d+/);
  if (!value || typeof value !== 'object') return;
  assert.ok(Object.isFrozen(value));
  for (const [key,v] of Object.entries(value)) {
    assert.doesNotMatch(key,/^(lat|long?|lng)$|latitude|longitude|coord|geometry|location/i);
    clean(v);
  }
}

function run<N extends ToolName>(ctx:ToolContext, tool:N, input:unknown) {
  const {context:next,result} = callTool(ctx,tool,input);
  if (!result.ok) assert.fail(tool + ' ' + result.code + ' ' + result.field);
  assert.equal(result.tool,tool);
  assert.deepEqual(result,callTool(next,tool,input).result);
  assert.deepEqual(wire(result),result);
  clean(result);
  return {ctx:next,data:result.data};
}
function bad(ctx:ToolContext, name:ToolName, input:unknown, expected?:string, field?:string) {
  const {context:after,result} = callTool(ctx,name,input);
  assert.equal(after,ctx);
  assert.equal(result.ok,false);
  assert.ok(failureCodes.includes(result.code));
  if (expected) assert.equal(result.code,expected);
  if (field) assert.equal(result.field,field);
  clean(result);
}
function planned(ctx=context(), arrival:string|null = null) {
  const result = run(ctx,'planJourney',{arrival});
  return {ctx:result.ctx, planHandle:result.data.planHandle};
}
const create = {requestId:'request:save', expectedRevision:0};
const lock = {requestId:'request:lock', expectedRevision:1,legId:'leg:intercity',
  reservation:{state:'user_says_booked',source:'policy:traveller',observedAt:null}};

test('R22 five replay rows match core, the golden selections, exact explanations and indicative totals', () => {
  const base = must(plan(sample));
  for (const [arrival,departure,gate,backup] of [
    ['04:30:00','17100','18720','17700'],['04:30:01','17700','19320','18000'],
    ['04:37:00','17700','19320','18000'],['05:00:00','18900','20305','19200'],
    ['08:00:01',null,null,null],[null,'17700','19320','18000']
  ] as const) {
    const {ctx,data} = run(context(),'planJourney',{arrival});
    const row = must(replayView(sample,arrival)).rows[arrival === null ? 0 : 1];
    const view = must(plan(sample,arrival));
    assert.equal(data.primary?.route ?? null,row?.recommendedService);
    assert.equal(data.backup?.route ?? null,row?.backupService);
    assert.equal(data.primary?.departure.value.seconds ?? null,departure);
    assert.equal(data.primary?.gate.value.seconds ?? null,gate);
    assert.equal(data.backup?.departure.value.seconds ?? null,backup);
    assert.deepEqual(data.arrival,wire(view.arrival));
    assert.deepEqual(data.ready,wire(view.ready));
    const explanation = run(ctx,'explain',{planHandle:data.planHandle}).data;
    assert.deepEqual(explanation,wire(explainPlan(sample,view,arrival === null ? undefined : base)));
    if (gate) {
      assert.equal(data.fare?.indicativeTotalPaise,104500);
      assert.equal(data.fare?.evidenceQuality,'indicative_only');
      assert.equal(data.fare?.verifiedTotalPaise,null);
    } else assert.equal(data.fare,null);
  }
});

test('R24 screening keeps acknowledgement scoped, passes constraints and preserves hard failures', () => {
  const {ctx,planHandle} = planned();
  const check = (fields:object) => run(ctx,'checkFeasibility',{planHandle,...fields}).data;
  const acknowledgements = [{journeyId,checkId:'terminal_cutoff/leg:intercity'}];
  const a = check({}), b = check({acknowledgements}), c = check({acknowledgements,conditions});
  assert.deepEqual([a.verdict,a.score,b.verdict,b.score,c.verdict,c.score],
    ['needs_evidence',60,'admissible_with_advisories',83,'blocked',25]);
  assert.deepEqual(check({}),a);
  for (const constraints of [{budgetCapPaise:100},{maxChanges:1},{maxSingleWalkSeconds:60},
    {deadline:{day:sample.dropDay,seconds:'18000'}}])
    assert.equal(check({constraints}).verdict,'blocked');
  assert.equal(check({constraints:{terminalCutoff:{day:sample.day,seconds:'63000'}}}).score,90);
  bad(ctx,'checkFeasibility',{planHandle,acknowledgements:[{journeyId,checkId:'absent'}]},'invalid_input');
  bad(ctx,'checkFeasibility',{planHandle,constraints:{budgetCapPaise:2.3}},'invalid_input');
  bad(ctx,'checkFeasibility',{planHandle,constraints:{deadline:{day:sample.day,seconds:'0',extra:1}}},'invalid_input');
});

test('R22 matrix is identical to Task 13 and zero delay searches all retained options', () => {
  const {ctx,planHandle} = planned();
  const opts = {conditions, fragilityThresholdSeconds:300};
  const matrix = run(ctx,'simulateDelays',{planHandle,...opts}).data;
  assert.deepEqual(matrix,must(simulateDelays(recorded.journey,sample,opts)));
  assert.equal(matrix[1]?.original.firstBreakSeconds,'181');
  assert.equal(matrix[1]?.adjusted?.slackSeconds,'-162');
  const result = run(ctx,'listAlternatives',{planHandle,conditions}).data;
  const first = matrix[1]?.adjusted?.results[0];
  assert.deepEqual(result.best,{...first?.continuation,gateArrival:first?.gateArrival});
  assert.deepEqual([result.best?.route,result.best?.departure.seconds,result.best?.gateArrival.seconds],
    ['356-M','18000','19577']);
  assert.equal(run(ctx,'listAlternatives',{planHandle}).data.best?.departure.seconds,'17700');
  const late = planned(ctx,'08:00:01');
  assert.equal(run(late.ctx,'listAlternatives',{planHandle:late.planHandle}).data.best,null);
  bad(ctx,'simulateDelays',{planHandle,...opts,offsets:[0]},'invalid_input');
  bad(ctx,'simulateDelays',{planHandle,...opts,offsets:[300,300]},'invalid_input');
  bad(ctx,'listAlternatives',{planHandle,conditions:[{kind:'weather',label:'rain',extra:true}]},'invalid_input');
});

test('R31 recorded create and lock drafts carry exact commands but never change session, receipt or locks', () => {
  for (const session of [newSession(),recorded.session]) {
    const exists = session.journeys.length > 0;
    const {ctx,planHandle} = planned(context(session));
    const before = JSON.stringify(session);
    const read = run(ctx,'readItinerary',{planHandle}).data;
    const draft = exists ? run(ctx,'lockLeg',{planHandle,...lock}) : run(ctx,'createJourney',{planHandle,...create});
    assert.equal(draft.ctx.session,session);
    assert.equal(JSON.stringify(session),before);
    assert.deepEqual(run(draft.ctx,'readItinerary',{planHandle}).data,read);
    assert.equal(read.revision,exists ? 1 : 0);
    assert.deepEqual(read.lockedLegIds,[]);
    assert.equal(draft.data.baseRevision,read.revision);
    assert.equal(draft.data.preview.screening.score,60);
    assert.deepEqual(draft.data.preview.lockedAfter,exists ? ['leg:intercity'] : []);
    assert.deepEqual(draft.data.command,exists ? {op:'lockLeg',journeyId,...lock}
      : {op:'create',journeyId,...create,legs:wire(recorded.journey.legs)});
    assert.equal(draft.ctx.draft?.draftHandle,draft.data.draftHandle);
    assert.equal(ctx.draft,null);
    assert.equal(discardDraft(draft.ctx).draft,null);
    const again = exists ? run(draft.ctx,'lockLeg',{planHandle,...lock,requestId:'request:second'})
      : run(draft.ctx,'createJourney',{planHandle,...create,requestId:'request:second'});
    assert.notEqual(again.data.draftHandle,draft.data.draftHandle);
    assert.equal(again.ctx.draft?.draftHandle,again.data.draftHandle);
  }
});

test('R31 no scenario including an equal time can enter either draft, and invalid targets are rejected', () => {
  for (const arrival of ['04:37:00','04:30:00','08:00:01']) {
    const {ctx,planHandle} = planned(context(),arrival);
    bad(ctx,'createJourney',{planHandle,...create},'scenario_not_committable');
    bad(ctx,'lockLeg',{planHandle,...lock},'scenario_not_committable');
  }
  const {ctx,planHandle} = planned(context(recorded.session));
  bad(ctx,'lockLeg',{planHandle,...lock,legId:'leg:absent'},'invalid_input','leg_not_found');
  bad(ctx,'lockLeg',{planHandle,...lock,legId:'leg:walk_start'},'invalid_input','lock_transit');
  bad(ctx,'lockLeg',{planHandle,...lock,expectedRevision:2},'stale_revision');
  bad(ctx,'lockLeg',{planHandle,...lock,requestId:'request:initial'},'invalid_input');
  bad(ctx,'createJourney',{planHandle,...create},'stale_revision');
  // Separate historical fixture. No returned draft is ever applied.
  const fixture = must(applyCommand(recorded.session,{op:'lockLeg',journeyId,...lock,requestId:'request:past'}));
  const updated = withSession(ctx,fixture.session);
  bad(updated,'explain',{planHandle},'stale_revision');
  const current = planned(updated);
  const ref = {planHandle:current.planHandle};
  bad(current.ctx,'lockLeg',{...ref,...lock,expectedRevision:2},'invalid_input','already_locked');
  const read = run(current.ctx,'readItinerary',ref).data;
  assert.deepEqual(read.lockedLegIds,['leg:intercity']);
  assert.equal(read.revision,2);
});

test('R34 malformed, unknown, foreign and cross-session handles cannot resolve or leak facts', () => {
  const {ctx,planHandle} = planned();
  assert.equal(planned().planHandle,planHandle);
  const foreign = createContext(sample,{owner:'other',sessionId,journeyId});
  const other = createContext(sample,{owner,sessionId:'other',journeyId});
  bad(ctx,'explain',{planHandle:'no'},'malformed_handle');
  bad(context(),'readItinerary',{planHandle},'unknown_handle');
  bad(other,'explain',{planHandle},'unknown_handle');
  bad(foreign,'explain',{planHandle},'wrong_owner');
  const draft = run(ctx,'createJourney',{...create,planHandle});
  bad(draft.ctx,'explain',{planHandle:draft.data.draftHandle},'malformed_handle');
  for (const fact of ['coordinates','latitude','seatAvailability','booking','corridor','date','mode','liveFare'])
    bad(ctx,'planJourney',{arrival:null,[fact]:'unsupported'},'unsupported_request');
  bad(ctx,'planJourney',{arrival:'24:00'},'invalid_input');
  // Host tools run in the conversation host (0031), never through callTool.
  for (const name of pending) assert.deepEqual(callTool(ctx,name,{}).result,
    {ok:false,tool:name,code:'host_only',field:'tool'});
  assert.deepEqual(callTool(ctx,'bookTicket',{}).result,
    {ok:false,tool:'unknown',code:'unsupported_request',field:'tool'});
});

test('R34 each strict envelope rejects extra fields and seeded garbage without throwing', () => {
  const {ctx,planHandle} = planned();
  const inputs = {planJourney:{arrival:null},explain:{planHandle},readItinerary:{planHandle},
    checkFeasibility:{planHandle},listAlternatives:{planHandle},simulateDelays:{planHandle,fragilityThresholdSeconds:300},
    createJourney:{planHandle,...create},lockLeg:{planHandle,...lock}};
  let seed = 140034;
  for (const {name} of catalogue) {
    bad(ctx,name,{...inputs[name],extra:true},'invalid_input');
    const garbage = [null,[],1,true,NaN,Infinity,undefined,{},'x'.repeat(100000),
      {planHandle:1},{arrival:[]},{planHandle:{nested:{}}},{planHandle,unknown:1}];
    for (const value of garbage) bad(ctx,name,value);
    for (let n=0;n<100;n++) {
      seed = (Math.imul(seed,1664525)+1013904223)>>>0;
      bad(ctx,name,{...inputs[name],['bad'+n]:garbage[seed % garbage.length]});
    }
    if (name !== 'planJourney') bad(ctx,name,{...inputs[name],planHandle:'invalid'},'malformed_handle');
    {
      const live = name === 'lockLeg' ? planned(context(recorded.session)) : {ctx,planHandle};
      const r = callTool(live.ctx,name,name === 'lockLeg' ? {...lock,planHandle:live.planHandle} : inputs[name]).result;
      assert.ok(r.ok);
      assert.equal(outputSchemas[name].safeParse({...r.data,extra:true}).success,false);
    }
  }
});

test('R24 public code sets and the generated provider catalogue stay in sync', () => {
  assert.deepEqual(sets.reason.options,feasibilityReasons);
  assert.deepEqual(sets.constraint.options,constraintNames);
  assert.deepEqual(sets.verdict.options,feasibilityVerdicts);
  assert.deepEqual(sets.kind.options,delayKinds);
  assert.deepEqual(sets.continuation.options,continuationCodes);
  assert.equal(catalogue.length,8);
  for (const tool of catalogue) {
    assert.match(tool.description,/only repeat values from returned data/i);
    assert.ok(Object.hasOwn(inputSchemas,tool.name));
    assert.equal(tool.inputSchema.additionalProperties,false);
    clean(tool);
  }
  assert.equal(createHash('sha256').update(JSON.stringify(catalogue)).digest('hex'),'9d94bcc773878e2ac6248b87fd4296f37562b9aeec65fad5228fb7e11aa642ca');
});
