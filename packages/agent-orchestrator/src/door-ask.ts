import { z } from 'zod';
import type { DoorView } from './door.ts';
import type { TripOption } from './trip.ts';

// Questions about a door-to-door plan. A model (or the rule reader) only chooses an intent;
// deterministic code answers from the checked plan's own strings, so no model ever writes a
// time, fare or duration (golden rule, decision 0027).

export const doorIntentSchema = z.union([
  z.strictObject({intent:z.enum(['summary','leave','arrive','fare','report','miss'])}),
  z.strictObject({intent:z.literal('late'),minutes:z.int().min(1).max(600)})
]);
export type DoorIntent = z.output<typeof doorIntentSchema>;
export const doorIntentGuide = [
  'Classify the traveller question about their door-to-door overnight trip. Answer with one JSON object only:',
  '{"intent":"summary"} overall plan; {"intent":"leave"} when to leave home; {"intent":"arrive"} when they reach the destination;',
  '{"intent":"fare"} cost; {"intent":"report"} when to be at the boarding point; {"intent":"miss"} what if they miss the city bus;',
  '{"intent":"late","minutes":N} their overnight bus will be N minutes late (convert hours to minutes, 1-600).',
  'Never include any other field or text.'
].join('\n');

// Deterministic reader for common phrasings; the fallback whenever no model is set or it fails.
export function readDoorIntent(question:string):DoorIntent {
  const q = question.toLowerCase();
  const mins = /(\d{1,3})\s*(?:min|mins|minutes|m)\b/.exec(q), hours = /(\d{1,2}|an|one|half an)\s*(?:hour|hours|hr|hrs)\b/.exec(q);
  if (/\b(late|delay|delayed|behind|stuck|slow)\b/.test(q)) {
    const n = mins ? Number(mins[1]) : hours ? (hours[1] === 'half an' ? 30 : /^(an|one)$/.test(hours[1] ?? '') ? 60 : Number(hours[1])*60) : 30;
    if (n >= 1 && n <= 600) return {intent:'late',minutes:n};
  }
  if (/\b(miss|missed|after that|next bus|backup)\b/.test(q)) return {intent:'miss'};
  if (/\b(fare|cost|price|pay|money|rupees?|ticket)\b|₹/.test(q)) return {intent:'fare'};
  if (/\b(report|boarding|board|bus station|be at)\b/.test(q)) return {intent:'report'};
  if (/\b(leave|start|go|head out|depart)\b/.test(q)) return {intent:'leave'};
  if (/\b(arrive|reach|door|get there|eta|when will i|destination)\b/.test(q)) return {intent:'arrive'};
  return {intent:'summary'};
}

const firstRide = (o:TripOption) => o.legs.find(l => l.kind === 'ride');
const end = (o:TripOption) => o.legs.at(-1)?.to ?? 'your destination';

// Every value below is a string the plan already holds (timetable search, core formatting, or
// the traveller's own entry). The sentence frame is fixed text.
export function answerDoor(view:DoorView, intent:DoorIntent):string {
  const r1 = firstRide(view.first), l1 = firstRide(view.last);
  const leave = 'Leave home by '+view.first.depart.display+(view.leaveNote ? ' '+view.leaveNote+',' : '')+(r1 && r1.kind === 'ride' ? ' and take the '+r1.route+' at '+r1.depart.display+' to '+r1.to : '')+'.';
  const arrive = 'You reach '+end(view.last)+' at '+view.last.arrive.display+(view.last.arrive.nextDay || view.bus.nextDay ? ' next morning' : '')+'.';
  switch (intent.intent) {
    case 'leave': return leave+' Be at '+view.bus.from+' by '+view.reportBy+'.';
    case 'arrive': return arrive+(l1 && l1.kind === 'ride' ? ' From the drop-off, '+l1.route+' at '+l1.depart.display+'.' : '');
    case 'report': return 'Be at '+view.bus.from+' by '+view.reportBy+' for the '+view.bus.depart+' bus. The plan gets you there '+
      (view.spareAtBoarding === 'just in time' ? 'just in time.' : 'with '+view.spareAtBoarding+' to spare.');
    case 'fare': return view.fare.text === 'Unknown' ? 'No fare for this trip is published.'
      : 'Known fares add up to '+view.fare.text+(view.fare.complete ? '.' : ', plus parts with no published fare.');
    case 'miss': {
      const next = view.laterOptions[0], n1 = next && firstRide(next);
      if (!l1 || l1.kind !== 'ride') return arrive;
      return next && n1 && n1.kind === 'ride'
        ? 'If you miss the '+l1.route+' at '+l1.depart.display+', take the '+n1.route+' at '+n1.depart.display+'; you reach '+end(next)+' at about '+next.arrive.display+'.'
        : 'If you miss the '+l1.route+' at '+l1.depart.display+', there is no later option in the timetable.';
    }
    case 'late': return 'With the bus arriving at '+view.bus.arrive+(l1 && l1.kind === 'ride' ? ', take the '+l1.route+' at '+l1.depart.display : '')+
      ' and reach '+end(view.last)+' at '+view.last.arrive.display+'. Your Hyderabad trip and the booked bus stay as planned.';
    default: return leave+' '+arrive;
  }
}

// A question goes to a model only when it carries no coordinate-like pair.
export function safeToSend(question:string) {
  return question.length <= 500 && !/[+-]?\d{1,3}\.\d{3,}\s*[,;/ ]\s*[+-]?\d{1,3}\.\d{3,}/.test(question);
}
