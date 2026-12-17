# DoorFare

A traveller should be able to choose a trip once, keep the parts they have committed to and change the rest as the journey unfolds.

**Stage 2** · The core and offline replay implement [Milestone 1, Check 1](docs/milestone-1.md). The disconnected browser page is pending.

## Run the replay

From the repository root in PowerShell, use Node 24 with the project dependencies installed. Disconnect from the network and run any of these commands.

```powershell
npm.cmd --offline run replay
npm.cmd --offline run replay -- --arrival 04:30:01
npm.cmd --offline --silent run replay -- --arrival 04:30 --json
```

The default command prints the number of [required checks](docs/milestone-1-coverage.md) passed, compares two arrivals at Kempegowda, then explains the journey and ₹1,045 indicative fare. At 04:30 the 04:45 departure qualifies. One second later the next recommendation is 04:55. The edit changes only that calculation. Use HH:MM or HH:MM:SS on 17 December 2026. Use npm’s silent option for JSON without npm’s own banner.

This private comparison covers one adult and 42 retained onward options. It cannot establish boarding rights, reporting or terminal cut-offs, step-free access, current seats, checkout price or actual arrival. It makes no live request and performs no transaction.

## Read in this order

1. [Browser experiment and evidence](research/README.md) covers exactly what worked without credentials or screenshots and where it can fail.
2. [Software requirements](docs/01-Requirements.md) specifies the passenger experience, system architecture, data contracts, failure handling and release tests. An [editable Word edition](docs/01-Requirements.docx) is included.
3. [Build and verification plan](docs/02-Implementation.md) sets out what to build first, how to test each component, and when to introduce GPS and machine learning. An [editable Word edition](docs/02-Implementation.docx) is included.

The Markdown files are the version-controlled source candidates. The Word editions reflect this review. Refresh both together when requirements change.

## Decisions from the notebook

### Can a browser agent do what a person did on TGSRTC?

Yes, a browser can follow the public search flow and read the text that a passenger sees. Use a small site-specific sequence with exact checks for cities, departure date, operator, service and stops. A language model can help interpret a request. It must never invent the price or decide to continue past an unexpected page. If the evidence disappears, say “Check with operator” and keep the schedule available.

A user-initiated lookup and a commercial inventory service have different reliability, data rights and operating costs. One verified query establishes technical feasibility for that page. Release decisions still need terms review, successful comparisons against the operator and a fallback. A normal web app cannot simply inspect another site's tab because of the [browser's same-origin policy](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy).

### Does “provider” mean redBus?

It can. TGSRTC is the operator in this example. redBus is a marketplace that may distribute the operator’s inventory. A licensed distributor is another possible source. Track the operator and the seller separately. The [redBus user agreement](https://www.redbus.in/info/useragreement) limits commercial use by aggregators, so a passenger search does not qualify DoorFare as a resale agent. The fallback order is approved inventory, a permitted user-requested lookup, a dated fare reference with seats unknown, then an operator link. A shared ticket can supply details after purchase. It cannot answer the pre-purchase availability question.

### Why can Buyhatke compare prices? Could we do the same for cabs?

[Buyhatke](https://www.buyhatke.com/get-extension) advertises a browser extension and product price history. Its public description does not establish how every quote is sourced. A shopping product often has a stable identity. Two rides with the same endpoints can differ by pickup time, category, availability and account. A website adapter cannot see a private native app quote.

[Uber's price endpoint](https://developer.uber.com/docs/riders/references/api/v1.2/estimates-price-get) requires approval and restricts competitive comparisons. [Rapido's customer terms](https://www.rapido.bike/CustomerTerms) restrict automation. Exclude both from automatic competitive fare collection. Compare published transit costs with a clearly labelled independent local estimate only when observed data supports it. For a ₹1,200 alternative versus a ₹970 bus with all other costs equal, the ride can cost up to ₹230 to break even. At ₹230 the totals tie. There is no need to read the other app.

### What is a deep link?

An ordinary link opens the provider. A deep link can open a particular screen with supported fields already filled. For example, [Uber documents](https://developer.uber.com/docs/riders/ride-requests/tutorials/deep-links/introduction) opening a ride request with pickup and destination. The traveller sees the current fare there and decides. [The link alone](https://developer.uber.com/docs/riders/ride-requests/tutorials/deep-links/faq) returns neither a fare nor an ETA. If unsupported, offer the official page and a copyable stop name. Never mark this handoff as a booking.

### Do I need a ticket or a car booking to use DoorFare?

No. A passenger can save a plan, take a walk-up service where allowed, board a bus that has room, or tell DoorFare “My friend is dropping me at the metro.” A walk-up ride still requires a valid fare or travel entitlement. A reserved service may require advance ticketing. The app must never imply a seat is guaranteed. The friend’s ride replaces only the affected leg. Ask for drop point, expected arrival and any contribution. Treat unknown cost separately from a confirmed free ride.

### How will the app tell whether I booked or boarded?

The app cannot discover an unrelated purchase from a seat count or GPS. It asks “Did you book this service?” and offers “I booked it”, “I’ll buy there”, “Still deciding” and optional ticket import. Show a self-report as such. A matching imported ticket supplies itinerary details but cannot prove that it remains valid. Only a current authorized status can support an operator-verified claim. Keep “Start trip” and “I’m on board” independent. The app remains useful without any ticket upload.

### Why change the plan if I have booked?

Your reservation stays fixed. Your ride to the station, walking time, departure platform, delays and the next local bus can change. Preserve the ticketed service and stops, then update the uncommitted legs. If reaching the booked bus becomes unlikely, show what is still possible and let the passenger decide. A new suggestion never cancels or changes a ticket.

### Can I see where I am and what comes next?

Yes, with optional on-device location during an active journey. Show current leg, last reliable position and age, next stop, remaining stops, destination alert and next connection. Use the rider’s position to guide that rider. A passenger on a parallel road does not establish the location of a public bus. When GPS is denied, the passenger can choose a stop manually. [Where is My Train](https://play.google.com/store/apps/details?id=com.whereismytrain.android) describes cell-tower positioning onboard. DoorFare’s first offline design uses cached stops and device fixes where available. It assumes no access to another app’s location data or private cell-tower database.

### What does confirmed or inferred tracking mean?

A fresh public record explicitly linked to the right service date and trip confirms the feed association. This says nothing about the ticket. Inferred tracking is a temporary estimate after that link breaks. Keep a small ordered route with the last good fix, recent movement, next stop, timestamps and source. A fresh observation for the same vehicle can support an inference only if direction, plausible movement and route shape agree. If only the timetable remains, display it as scheduled. When data returns, reconcile with fresh trip evidence before restoring the live label.

### Why two machine learning models?

An ETA model estimates when a vehicle reaches a stop. A fare model estimates a generic ride cost. Their labels, risks and tests differ. Build deterministic transfers and schedule-based fallback first, evaluate ETA prediction second, and defer fare learning until enough suitable quotes or receipts exist. Neither model can reveal an available seat. The planner decides what the passenger can catch from the times and constraints.
