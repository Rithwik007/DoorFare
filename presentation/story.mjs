import {F as f,C} from './env.mjs';
export const urls=["https://support.google.com/maps/answer/7565193?co=GENIE.Platform%3DiOS&hl=en-ZZ","https://www.redbus.in/","https://help.transitapp.com/article/90-does-transit-work-offline","https://gtfs.org/documentation/schedule/reference/","https://www.openstreetmap.org/copyright"];
export const refs=['Google, “Plan your commute or trip,” Google Maps Help, iOS.','redBus, “Bus Booking Online and Train Tickets at Lowest Price.”','Transit, “Does Transit work offline?,” Transit Support.','MobilityData, “GTFS Schedule Reference,” Time.','OpenStreetMap, “Copyright and License.”'];
export const titles=[
['DoorFare: Offline Journey Planning Around Booked Trips','Recommended. It identifies the constraint and the offline setting in plain language.'],
['DoorFare: Explaining Transfers Across Transit Modes','Emphasises the explanation and the comparison study.'],
['DoorFare: Safe Replanning for Intercity Bus Journeys','Highlights the software rule protecting a booked trip.'],
['DoorFare: Door-to-Door Planning with Fixed Bookings','Names the full journey and the part the passenger needs to preserve.']];
export const qa=[
['Is this just Google Maps?','Google documents mixed modes. Our test asks whether a locked trip survives a change and whether a student can explain the next bus.'],
['What is the contribution?','One repeatable test links an overnight timetable conflict to the final arrival while a booked leg stays fixed.'],
['Where do the data come from?','A saved operator listing, timetable extracts and walking estimates. Reuse rights remain under review. Keep this example private.'],
['Why a minor project?','One corridor and one change of arrival time make a small study feasible. Wider coverage and mobile tracking need separate evidence.'],
['How will you evaluate it?','Use paired tasks against the same trip in existing apps. Record time, errors, confidence and observed misses separately.'],
['What if a source changes?','A digest mismatch stops the build. Review the new source, its rights and the expected trips before replacing the sample.'],
['Why defer OpenTripPlanner?','A direct scan covers these retained departures. Compare a routing engine when additional paths or transfers need a graph.'],
['Why TypeScript before Android?','One calculation runs in Node and the browser. The web demo needs no phone permissions. A native port would need parity tests.'],
['What could invalidate the result?','A closed path, a different service calendar or a reporting rule could break the transfer. Record unknowns and check them on site.'],
['Can the guide reduce the scope?','Keep one transfer and its explanation. Cut optional edits or the API before cutting offline checks or consent.'],
['What already works?','Run npm.cmd --offline test and npm.cmd --offline run replay. The command checks identity and transfer cases before printing.'],
['Why disable the operator lookup?','Its permitted use remains unverified. A recorded listing cannot establish current availability. The demo uses local data.'],
['How do you know I booked?','The user can declare a commitment. The lock protects the plan locally and makes no claim about a valid ticket.'],
['Why use this transfer allowance?','It is an assumption that includes the walk. Compare it with consented observations before relying on it for advice.'],
['What if no bus qualifies?','Report the end of the retained sample. Other services may exist outside the data. Never turn missing data into a fare of zero.']];
const fill=x=>C[x]||'TO FILL',a=f.cases[0],b=f.cases[1],d=f.default,l=f.legs,rs=n=>'₹'+(n/100).toLocaleString('en-IN'),cl=t=>t.slice(0,5);
const stats=k=>f.requirements.filter(x=>x[2]===k).length;
export const period=C.projectDurationWeeks?C.projectDurationWeeks+' weeks':'N weeks (to confirm)';
const weeks=Number(C.projectDurationWeeks||f.assumedWeeks);
const w=x=>Math.max(1,Math.round(x*weeks/f.assumedWeeks));
export const phases=['Agree on the title, rights and test cases with the guide.','Finish the offline page and review the transfer explanation.','Build the passenger editor and test locked trips.','Review consent, run paired tasks and record failures.','Review the findings with the guide and submit the report.'].map((v,i)=>['Weeks '+[1,3,6,10,13].map(w)[i]+'–'+[2,5,9,12,14].map(w)[i],v]);
export const evidence={
 student:'Rithwik’s brief and deck-config.json. Unfilled details remain explicitly pending.',
 planner:'node presentation/facts.mts, plan(), replayView(), explainConnection(), cases and default. docs/decisions/0002, D02, D05, D07 and D10.',
 trip:'node presentation/facts.mts, assembleSample(), legs and total. research/README.md, worked example. D06, D08, D09, D42.',
 core:'docs/core-api.md, lock.ts, actions.ts, session.ts, time.ts, totals.ts and ranking.ts. D03–D12, D45–D52. npm.cmd --offline test, R09, R16, R17 and A05-core.',
 tech:'package.json, packages/core/tsconfig.json, docs/decisions/0001 final decision, 0004 and docs/notes/browser-packaging.md.',
 counts:'node presentation/facts.mts runs npm.cmd --offline test. Counts all core .ts files, physical source lines, matrix rows and numbered decisions. sequences.test.ts seed loop.',
 state:'README.md, docs/milestone-1.md, docs/traceability.md and git log. Status covers the product at the audited snapshot only.',
 walk:'research/README.md, walking estimates. tools/derive-sample.mts verifies the research bytes. sample.ts checks the input structure.',
 scope:'Proposed minor boundary in the guide brief. docs/02-Implementation.md §1 and §3. No deployment or study results claimed.',
 study:'Proposed subset of docs/02-Implementation.md §6, passenger pilot, and docs/01-Requirements.md §7. Consent and sample sizes are targets.',
 risk:'AGENTS.md, research/README.md, docs/decisions/0002 D02 and docs/decisions/0006. No release permission or field validation inferred.',
 plan:'Proposed review schedule in the brief and deck-config.json. Assumed duration applies only while the field is empty.',
 future:'Future proposal only. docs/02-Implementation.md §§4–6 and docs/decisions/0001. Vite is a proposal in this brief.',
 compare:'Official pages [1]–[3], limited to their stated scope. Unverified features have no positive or negative claim.',
 proof:'node presentation/offline.mts, local file in offline Chrome, invalid entry, arbitrary edit and cold browser restart.',
 nav:'Presentation outline, guide approval request and appendix navigation. No empirical claim.'};
export const S=[];
function add(title,area,kind,rows,tag,say,extra={}){
 const n=S.length+1;
 S.push({n,title,area,kind,rows,tag:tag.split(' '),say,...extra});
}
add('DoorFare','Minor project proposal','cover',[titles[0][0].split(': ')[1],C.studentName+'  /  '+C.programme+'  /  '+C.institute,'Roll  '+fill('rollNumber')+'     Department  '+fill('departmentName'),'Guide  '+fill('guideName')+'     Designation  '+fill('guideDesignation'),'Academic year  '+fill('academicYear')+'     Semester  '+fill('semester'),'Date  '+fill('presentationDate')+'     Graduation  '+C.expectedGraduationYear],'student scope','Good morning. I am '+C.studentName+'. I would like your approval for a minor project about a decision people face when an overnight bus arrives in a new city. Suppose I already have my ticket from Hyderabad to Bengaluru. My destination is a college gate. Which bus can I still catch after I get off? Let me show you why the answer depends on a surprisingly small detail.')
const hook=[a,b].map(x=>[x.arrival,x.ready,x.depart,x.gate]);
add('One second. Ten minutes.','A transfer at Kempegowda','hook',hook,'planner trip','Imagine I reach the terminal at '+cl(a.arrival)+'. The example allows '+f.allowance+' minutes to change buses, including my walk. I am ready exactly when the bus is due to leave. Our rule accepts equality. Now add one second. That same bus leaves before I am ready, so the next option changes. The estimated time at the gate moves from '+cl(a.gate)+' to '+cl(b.gate)+'. This is a boundary in the timetable calculation. A driver may behave differently on the day.',{dark:true,link:['Try the planner',7]});
add('Which arrival time should I trust?','The problem','pairs',[
['Before the bus','I need a metro and a walk to reach my overnight bus.'],
['Two schedules','The operator lists '+cl(a.arrival)+'. The timetable says '+cl(d.arrival)+'.'],
['After midnight','The next local bus depends on the new date and the walk.'],
['After booking','Can I change the connection and keep my original bus?'],
['Whole trip cost','A missing local fare leaves the total unknown.']],'planner core trip','In the saved example, a student goes from Punjagutta to CHRIST Central Campus. The student has to reconcile the metro timetable, a ticket listing and the local departures. For the same Bengaluru stop the sources disagree by '+f.disagreement+' minutes. Neither records an actual arrival. We keep both, use the later one for the default calculation, and let the student explore the earlier case. A delayed trip also raises a second question. What happens to the part I have already paid for?',{link:['Data sources',34]});
add('What other travel tools already do','Official product descriptions','compare',[
['Product','Mixed modes','Offline planning','Explains risk','Locks a leg'],
['Google Maps [1]','Yes, on iOS¹','Not verified','Not verified','Not verified'],
['redBus [2]','Not verified','Not verified','Not verified','Not verified'],
['Transit [3]','Not verified','Schedules','Not verified','Not verified']],'compare core','Google Maps documents combining transit with other modes in supported places. The redBus site handles intercity ticket sales. Transit documents offline planning using schedules. These are useful capabilities. An unverified cell means the particular page I checked did not establish the feature. It would be unfair to claim the product lacks it. My project asks a narrower question. Can I preserve the traveller’s declared commitment while explaining which alternative now reaches the gate soonest?',{link:['Dated references',18]});
add('Keep the booked leg. Explain the change','Proposed solution','pairs',[
['Lock the trip','A rider marks a leg as booked. Edits cannot replace it.'],
['Keep the date',f.overnight.slice(0,5)+' on the service day means '+cl(d.arrival)+' the next day.'],
['Explain the choice','Rank by gate arrival and show a backup offline.'],
['Show the evidence','Label the source and basis. Say when age is unknown.'],
['Price honestly','If a fare is missing, show a subtotal.']],'core planner trip','The contribution is a set of rules that we can test together. The rider identifies the service to keep. The planner can change a local connection without overwriting that service. It records time beyond midnight against the original service day. It checks the final walk before ranking arrivals and preserves missing fares as unknown. If two edits conflict, the stale edit fails. We can replay the same inputs and explain exactly which rule changed the answer.',{link:['Decision log',28]});
const L=(i,name)=>[l[i].start,name,l[i].end,l[i].paise?rs(l[i].paise)+' '+l[i].priceBasis:'Estimated'];
add('From Punjagutta to the campus gate','One adult, 16–17 December 2026','timeline',[
[L(0,'Walk to metro'),L(1,'Metro to MGBS'),L(2,'Walk to bus')],[L(3,'Overnight bus'),L(4,'Change stops'),L(5,d.bus),L(6,'Walk to gate')]],'trip planner walk','Read this as one journey. We leave the street near Next Galleria Mall and allow for station entry. The metro and a short walk take us to Mahatma Gandhi Bus Station. We travel overnight and use the later schedule in Bengaluru. The transfer allowance already includes the walk between stops. The local bus takes us to Muneshwara Devasthana. From there we walk to Gate 1. The fare figures combine published references with a recorded listing, so the indicative total is '+f.total.toLocaleString('en-US')+' paise.',{link:['Journey evidence',34]});
add('Which bus can I catch now?','Interactive schedule replay','demo',f.cases,'planner proof','Let us change the arrival together. I will try '+cl(a.arrival)+' and then add one second. Notice that the recommended bus changes and the original trip stays intact. Now try '+cl(f.cases[3].arrival)+'. A different route reaches the gate sooner. The final preset moves beyond the available departures in our sample. We cannot infer that all buses have stopped. If I type an invalid hour, the previous valid result stays on screen. Reset returns to the later timetable. The calculation runs locally with the network disabled.',{link:['Open offline demo',0]});
add('One calculation serves both clients','System design','layers',[
['Verified input','Pinned timetable extracts and OpenStreetMap walk estimates'],
['Working core','Time, paise, source labels and dated journey legs'],
['Working rules','Locks, safe retries, ranking and explanations'],
['Available here','Command-line replay and this offline demonstration'],
['Planned clients','Passenger web app next. Android is future work.']],'core tech walk proof future','The build checks the saved source files before using their timetable rows. The TypeScript library takes validated values as inputs. It has no dependence on a browser, a server clock or a provider connection. Booking locks and safe retries belong to that library. Our command and this presentation call the same planner and explanation functions. The dedicated passenger page is still pending. The presentation lets us review the interaction before investing in that page.',{link:['Glossary',33]});
add('Why start with TypeScript?','Implementation choices','pairs',[
['TypeScript','Strict checks catch errors. The compiler emits browser code.'],
['Node.js '+f.node.split('.')[0],'The built-in test runner replays mistakes from fixed seeds.'],
['Dependencies',Object.keys(f.prod).length+' runtime, '+Object.keys(f.dev).length+' development packages. Node types support tests.'],
['Transit data','GTFS defines service times. Walks use OpenStreetMap.'],
['Proposed web app','React and Vite for edits. A Node API can serve plans.']],'tech walk future','I compared a native Android stack, a Python service with a web client, and TypeScript on both sides. TypeScript lets us run the same decision logic in a browser with no server. The compiler and Node types are the only direct development packages. I propose React and Vite for the passenger interface. A small Node service could supply plan data while the transfer calculation stays local. A graph engine and spatial database can wait until a wider network justifies them.',{link:['Alternatives',35]});
add('What has passed so far?','Engineering checks','stats',[
[f.pass,'offline tests passed'],[f.seeds,'seeded edit sequences'],[f.requirements.length,'requirements and cases'],
[f.rules.length,'rules in '+f.records.length+' decision records'],[f.modules,'core source modules'],[f.lines.toLocaleString('en-IN'),'lines of core code']],'counts proof core','The test count comes from a fresh run. One stateful test exercises '+f.seeds+' repeatable command sequences. For example, it retries a request after another edit and checks that a locked leg stays unchanged. These sequences belong to one test, so I count them separately. The traceability matrix also includes work that has not started. The demonstration checks another property directly by running the browser offline and counting requests. None of these checks measures performance on the road.',{link:['Test inventory',29],dark:true});
add('Where the minor project ends','Product roadmap','pairs',[
['Stages 0 and 1','Evidence and journey contracts are in place. Rights pending.'],
['Stage 2','In progress. Replay works. The product page is pending.'],
['Stage 3','Planned passenger interface and a small study.'],
['Stages 4 and 5','Future Android guidance, tracking, alerts and field pilot.'],
['Stage 6','Future arrival and fare models need suitable observations.']],'state scope future','I am asking for approval through Stage 3. We already have the data review, the journey contracts and the command-line explanation. Stage 2 remains open because its own page still needs a disconnected restart check. Stage 3 would add a passenger-facing editor and saved plans. I propose a limited study alongside that work. A larger field pilot, phone tracking and predictive models have different data and permission requirements. I would keep them for a possible major project.',{link:['Later stages',36]});
add('Work plan for '+period,C.projectDurationWeeks?'Proposed review schedule':'Assumption for planning only, '+f.assumedWeeks+' weeks','pairs',phases,'plan scope','The duration still needs confirmation. I propose reviewing the data boundary before expanding the interface. Next I will demonstrate the standalone page with the network disconnected. Then I can connect the passenger editor and test changes around a locked leg. I will bring the task sheet and consent process back for review before recruiting anyone. The closing review will include the code, a reproducible demonstration and a report that includes unsuccessful cases.',{link:['Approval details',37]});
add('Can students make a better connection?','Proposed evaluation','pairs',[
['Correctness','Check overnight timing, locks and missed buses by hand.'],
[f.pairs+' paired plans','Compare the same journey in existing apps and DoorFare.'],
['At least '+f.volunteers+' trips','Observe consenting volunteers or accompany them.'],
['Measures','Time, wrong stops, missed buses and confidence in what to do.'],
['Report','Show paired differences, failures and unknown outcomes.']],'study scope','For each paired plan I will give the participant the same constraints using existing apps and DoorFare, alternating the order to reduce practice effects. I will time the decision and ask how confident they are about their next action. With consent I will record wrong stops and missed connections on volunteered or accompanied trips. I will report paired differences and preserve failures and unknown outcomes. These are learning targets. They cannot establish citywide accuracy or a statistically reliable benefit.',{link:['Acceptance cases',38]});
add('What could make the advice wrong?','Risks and safeguards','pairs',[
['Unclear rights','Keep the sample private pending a data-use review.'],
['Operator lookup','Research only. The booking-page lookup stays disabled.'],
['Field uncertainty','Check walking times, service days and reporting rules.'],
['Privacy','No location, background tracking or passenger data collection.'],
['Limited coverage','One corridor. Scheduled times cannot prove a seat is available.']],'risk state scope','I cannot verify the reporting deadline at the terminal or the walk between actual bays. The retained service calendar also has limits. I will flag those gaps and record what the field checks show. The research lookup stays disabled pending permission. This demo asks for no location or passenger identity. If data reuse is refused, I will keep this material private and seek an authorised replacement before any wider evaluation or distribution.',{link:['Privacy notes',34]});
add('What I will submit','Minor project deliverables','pairs',[
['Planner','A tested offline calculation for one corridor.'],
['Passenger page','Save a plan, change a leg and see why the advice changed.'],
['Evaluation','A reproducible test suite and a report on passenger tasks.'],
['Outside scope','No booking, payments or seat confirmation.'],
['Limits','No claim to find the cheapest route across all services.']],'scope study risk','My submission will let an examiner reproduce the main transfer, change the time and inspect the explanation. The passenger interface will show the consequences of an edit before accepting it. I will include an evaluation report that separates a software failure from missing evidence. If a timetable lacks a required field, the report will show that limitation. Ticket purchases and payments remain with the operator. The project supports a decision on one corridor.',{link:['Guide questions',30]});
add('Which title should we approve?','Decision requested','titles',titles.map((x,i)=>[i===0?'Recommended':'Option '+(i+1),x[0]]),'scope student plan study','I recommend the opening title because it states what the traveller needs to preserve and where the calculation runs. The alternatives emphasise explanation, safe edits or the full door-to-door journey. Could we agree on the title and the boundary through Stage 3? I would also like your guidance on data permissions, how often to review the work and whether the proposed paired comparison is appropriate. Once those decisions are clear, I can plan the next demonstration.',{link:['Sources',18]});
const extra=(t,kind,rows,src,say,link)=>add(t,'Appendix',kind,rows,src,say,{link});
extra('Agenda and evidence','agenda',[['01  Proposal',1],['02  One second',2],['03  Problem',3],['04  Comparison',4],['05  Solution',5],['06  Journey',6],['07  Demo',7],['08  Architecture',8],['09  Stack',9],['10  Tests',10],['11  Scope',11],['12  Schedule',12],['13  Evaluation',13],['14  Risks',14],['15  Outcomes',15],['16  Title choice',16],['References',18],['Requirements',21],['Decisions',28],['Inventory',29],['Questions',30],['Glossary',33],['Data rights',34],['Stack options',35],['Future work',36],['Student details',37],['Acceptance',38],['Return to demo',7]],'nav','Select a section to jump to it. The main talk ends at the title decision. Use the following pages only for discussion.');
for(let i=0;i<3;i++){
 const list=i===2?[[6,'Rithwik, “DoorFare,” private project documentation.','Requirements, implementation plan and decisions.'],[7,'Rithwik, “Pinned schedule comparison,” private data.','Research records, derived timetable sample and offline tests.']]:refs.slice(i*3,i*3+3).map((t,j)=>[i*3+j+1,t,urls[i*3+j].replace('https://','').replace('www.','')]);
 extra(['Official product references','Transit data references','Project references'][i],'refs',list,i===0?'compare':i===1?'walk':'state counts','Access date for each item is '+f.reviewDate+'. The locator is plain text so opening this slide makes no web request. '+['These are product descriptions, not comparative performance tests.','The timetable standard permits times after midnight. Walking estimates use © OpenStreetMap contributors, ODbL.','See the ledger for the audited revision, files and verification commands.'][i],i===2?['Traceability',21]:['More references',19+i]);
}
const summaries=['Places, dates and constraints','Valid stops and transfer rules','Rank whole journeys','Party costs and missing fares','Explain and preview edits','City rules and personal lifts','Separate plan and trip states','Review external bookings','Protect a declared reservation','Walk-up eligibility','Safe operator handoff','Next action and stop list','Location evidence and age','Recovery and alerts','Preserve the offline route','Dated leg identity','Retry and edit conflicts','Schedule disagreements','Authorised lookup only','Separate fare from availability','Optional forecasts','Privacy and deletion','Accessibility and reliability','Performance budget','Complete one adult trip','Replace the feeder safely','Walk-up and handoff checks','Recover after signal loss','Overnight transfer and lock','Handle lookup failures','Privacy and offline checks'];
let offset=0;
for(const [i,n] of [5,5,5,6,3,4,3].entries()){
 const rr=f.requirements.slice(offset,offset+n);extra(rr[0][0]+' to '+rr.at(-1)[0]+' in the project matrix','trace',rr.map(([id,,st],j)=>[id,summaries[offset+j],st]),'state','Core only means milestone calculation and replay, with the product page still pending. Partial means work in progress. Pending means work has not started. '+rr.map(x=>x[0]+' '+x[1]).join(' '),i===6?['Decisions',28]:['Next IDs',22+i]);offset+=n
}
extra('Decisions that shape the demonstration','pairs',[
['0001','Use one TypeScript library for Node and browsers.'],
['0002 and 0003','Keep overnight seconds and integer paise. Equality counts.'],
['0004 and 0005','Isolate Node types in tests. Reject edits to locked legs.'],
['0006','Use only the pinned sample and label incomplete identities.'],
['0007','Share the explanation. Require both test families in replay.']],'tech core counts','The final decision in record 0001 supersedes the earlier options. The sample can demonstrate a change in recommendation without establishing vehicle identity.',['Test inventory',29]);
const tt=f.tests,parts=[['Values','time money evidence core'],['Contracts','R07 R09 R16 R17'],['Planning','SAMPLE D05 D06 D07 D10'],['Acceptance','A01-core A05-core'],['Explanation','EXPLAIN REPLAY'],['Research','research']];
extra('Test inventory by area','trace',parts.map(([label,keys])=>[label,keys.split(' ').join(', '),String(keys.split(' ').reduce((s,k)=>s+tt[k],0))]),'counts','The suite includes research checks, not just product tests. The command runs '+f.mandatory+' mandatory identity and transfer checks. '+Object.entries(tt).map(([k,v])=>k+' '+v).join(', '),['Acceptance',38]);
function questions(i){extra('Questions for discussion '+(i+1),'qa',qa.slice(i*3,i*3+3),'core tech study risk future compare',qa.slice(i*3,i*3+3).map(x=>x.join(' ')).join(' '),['More questions',[31,32,39,40,30][i]])}
questions(0);questions(1);questions(2);
extra('Terms used in the proposal','pairs',[['Leg','One part of a trip, such as a walk or a bus ride.'],['Lock','A local rule that prevents an edit to a committed leg.'],['Service day','The date on which the scheduled trip begins.'],['Ready time','Arrival plus the time allowed to change buses.'],['Replay','Run a saved example again with a chosen arrival.']],'core planner','A local lock protects a plan. It does not prove a purchase.',['Data notes',34]);
extra('Where the example comes from','pairs',[
['Schedules','Metro, intercity and Bengaluru bus timetable extracts.'],
['Listing','An earlier public observation with no current availability.'],
['Walks','© OpenStreetMap contributors, ODbL. Paths need field checks.'],
['Privacy','The presentation excludes coordinates and passenger records.'],
['Data rights','Keep files private. The research lookup stays disabled.']],'walk risk trip','The build compares the derived file with a fresh derivation after checking the research digests. The browser receives only the planning projection. Direction, stop sequence and calendar evidence remain incomplete.',['References',19]);
extra('Why defer the larger stack?','pairs',[
['Android','Device alerts need native tests. This exercise needs no GPS.'],
['Python and FastAPI','A local server would add a step to an offline edit.'],
['OpenTripPlanner','Revisit for alternate stops and more complex transfers.'],
['PostgreSQL','The single saved example needs no database service.'],
['PostGIS','Revisit spatial queries when the network grows.']],'tech future','The accepted decision selected option B after comparing a native stack and a Python backend with a web client. A later Android client would need a new interface and parity tests.',['Future work',36]);
extra('Possible major project extensions','pairs',[
['Stage 4','Test Android notifications and opt-in trip tracking.'],
['Recovery','Reject stale observations and show their age after signal loss.'],
['Stage 5','Run a wider field pilot only after approvals.'],
['Stage 6','Compare CatBoost arrival estimates with the timetable.'],
['Fare ranges','Use consented data and evaluate on separate travel dates.']],'future','These are future research options only. The models need suitable observations and a comparison against a baseline. A forecast cannot establish seat availability.',['Risks',14]);
extra('Proposal details to confirm','pairs',[['Roll number',fill('rollNumber')],['Guide',fill('guideName')+', '+fill('guideDesignation')],['Department',fill('departmentName')],['Year and semester',fill('academicYear')+' / '+fill('semester')],['Duration and date',fill('projectDurationWeeks')+' weeks / '+fill('presentationDate')]],'student plan','Confirm these details before formal submission. The review plan remains provisional until the duration is known.',['Work plan',12]);
extra('Which release checks apply here?','pairs',[
['A01 and A05','Replay the adult journey, overnight change and lock conflict.'],
['A02 and A03','Test a lift and ticket states in the proposed passenger page.'],
['A07 subset','Test offline access, privacy and keyboard navigation.'],
['A04 and A06','Tracking and provider failure cases are outside this scope.'],
['Release status','No release case has full sign-off.']],'study state scope','Use npm.cmd --offline run replay alongside the automatic tests. Record unavailable field evidence separately. A07 location permissions and performance budgets need later work.',['Requirement list',21]);
questions(3);questions(4);
export const markers=[stats('Core only'),stats('Partial'),stats('Pending')];
