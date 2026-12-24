import { freeze } from './inputs.ts';
import { original } from './ledger.ts';
import type { Fact, Ledger } from './ledger.ts';

export const replyCodes=Object.freeze(['ungrounded_literal','unknown_slot','stale_slot','malformed_slot',
  'empty_reply','scenario_slot_without_label','misplaced_slot'] as const);
type Code=typeof replyCodes[number];
type Span=Readonly<{start:number;end:number}>;
const glue='a an the your you can should would will may if it is are be to from for at on in by with and or then '+
  'arrive arriving arrival depart departure take catch leaves ready wait walk bus metro service route gate '+
  'recommended backup estimated scheduled onward fare indicative total score checks passed failed unknown '+
  'transfer allowance time spare later earlier about next option change destination start reach '+
  // Decision 0023: non-quantity words for delay, lock and save replies.
  'delay delays breaks holds miss missed connection save saved lock locked booked nothing not no this that of here '+
  // Decision 0031: explanatory words for real-model replies. Words only: numerals and number words stay forbidden.
  'because so but still only too enough tight comfortable early late plan trip journey leave home door stop station '+
  'risky safe rain luggage night morning after before need there yes help helps feasibility verdict'
const words='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen '+
  'sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand '+
  'million billion lakh crore dozen half quarter double triple first second third fourth fifth';
// The exact words a reply template may use besides slots. Adapters show this list to a model.
export const replyVocabulary=Object.freeze(glue.split(' '));
function forbidden(word:string) {
  const lower=word.toLowerCase();
  return words.split(' ').includes(lower) || !glue.split(' ').includes(lower);
}
// Times that belong to the recommended bus. They are wrong in any sentence about missing it, and after
// the backup has been named, however true they are on their own (decision 0021, addendum).
const ofRecommended=new Set(['earliest.departure.value','primary.departure.value','primary.gate.value',
  'connection.facts.primary.slack','best.departure','best.gateArrival']);
function misplaced(raw:string,parts:readonly (Span & {fact:Fact})[]) {
  return parts.find(p=>{
    if (!ofRecommended.has(p.fact.field)) return false;
    const end=/[.!?\n]/.exec(raw.slice(p.end))?.index ?? raw.length;
    return /\bmiss(ed)?\b/i.test(raw.slice(0,p.end+end)) ||
      parts.some(q=>q.end<=p.start && q.fact.field.startsWith('backup.'));
  });
}
function local(f:Fact) {
  const label=f.provenance==='scenario'?'what-if · ':f.provenance==='adjusted'?'what-if adjusted · ':'';
  return label+f.rendered;
}

// Template offsets and final bindings use half-open UTF-16 ranges. Braces
// are reserved. Scan the whole template before rendering any numeric value.
export function renderReply(l:Ledger,raw:unknown) {
  const valid=!!l && original(l)===l;
  function reject(code:Code,start:number,end:number) {
    return freeze({ok:false as const,code,spans:[{start,end}],fallback:valid?l.fallback:null,
      fallbackLabel:valid?l.fallbackLabel:null});
  }
  if (typeof raw!=='string'||!raw.trim()) return reject('empty_reply',0,typeof raw==='string'?raw.length:0);
  if (!valid || raw.length>4096) return reject('malformed_slot',0,raw.length);
  const parts:(Span & {fact:Fact})[]=[];
  const tokens=/\{\{[^{}]*\}\}|[{}]|\p{N}+(?:[.,:]\p{N}+)*|[a-zA-Z]+|[ \n.,!?:]+|./gsu;
  for (const match of raw.matchAll(tokens)) {
    const token=match[0], start=match.index, end=start+token.length;
    if (token.startsWith('{') || token==='}') {
      const slot=/^\{\{(f[1-9][0-9]*)(\|raw)?\}\}$/.exec(token);
      if (!slot || (start>0 && !/[ \n]/.test(raw.charAt(start-1))) ||
          (end<raw.length && !/[ \n.,!?:]/.test(raw.charAt(end)))) return reject('malformed_slot',start,end);
      const fact=l.facts.find(f=>f.id===slot[1]);
      if (!fact) return reject('unknown_slot',start,end);
      if (fact.stale || fact.planHandle!==l.planHandle || fact.revision!==l.revision)
        return reject('stale_slot',start,end);
      if (slot[2]) return reject(fact.provenance==='recorded'?'malformed_slot':'scenario_slot_without_label',start,end);
      parts.push({start,end,fact});
    } else if (!/^[ \n.,!?:]+$/.test(token) && forbidden(token)) return reject('ungrounded_literal',start,end);
  }
  if (!parts.length) return reject('ungrounded_literal',0,raw.length);
  const wrong=misplaced(raw,parts);
  if (wrong) return reject('misplaced_slot',wrong.start,wrong.end);
  let text='',cursor=0;
  const bindings=parts.map(({start,end,fact})=>{
    text+=raw.slice(cursor,start);
    cursor=end;
    const offset=text.length;
    text+=local(fact);
    return {id:fact.id,start:offset,end:text.length};
  });
  return freeze({ok:true as const,text:text+raw.slice(cursor),bindings});
}
