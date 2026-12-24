# DoorFare

DoorFare plans journeys from door to door. It began with one overnight trip, Hyderabad to Bengaluru, and now finds buses, trains and the Hyderabad Metro between any two towns its timetables cover. It shows live APSRTC and TGSRTC buses where they can be tracked, and re-plans the end of a trip when a bus runs late.

**Open it:** [door-fare.vercel.app](https://door-fare.vercel.app). The free server sleeps when unused, so the first request can take a minute.

This is a B.Tech minor project by Rithwik at VNR VJIET, Hyderabad. DoorFare sells nothing and books nothing.

## The rule behind it

Ordinary, repeatable code works out every time, fare, transfer gap and delay. A language model may work out what you are asking and phrase an answer, but **it is never the source of a number**. A reply containing a number that did not come from a checked result is refused, and the checked explanation is shown instead. Without a model, a built-in rule reader answers. [Decision 0008](docs/decisions/0008-neuro-symbolic-direction.md) explains why.

## What it does

| Page | What you can do |
|---|---|
| **Travel** | Search between any two towns, stations or village stops by bus, train and metro. Open a leg for the day's direct services, booking links and live status. Show the trip on a map with the live bus. |
| **Plan your night** | Enter an overnight bus you have booked, Hyderabad to Bengaluru. DoorFare works out when to leave home and how to reach your door, and never moves the booked bus. |
| **Tonight** | See the saved plan, re-plan for a late bus, ask questions, or match your location to your own stops. The last plan opens without a network. |
| **City trips** | Metro and city buses in Hyderabad, city buses in Bengaluru. |
| **Replay lab** | One recorded night with every checker: what-if arrivals, delays, locking a booked leg, re-planning after you confirm, and the copilot. |
| **Data & privacy** | Where the numbers come from, what is not known, and what stays on your device. |

## What is covered

| Area | Timetables | Live buses |
|---|---|---|
| Telangana | All TGSRTC buses, Hyderabad Metro with fares | About 1 scheduled bus in 8 by day, very few late at night |
| Andhra Pradesh | APSRTC | About 4 scheduled buses in 10 by day |
| Karnataka | Reserved long-distance buses only, plus Bengaluru city buses in City trips | None |
| Maharashtra | MSRTC from some towns, later stops estimated | None |
| All India | Trains, from an unofficial timetable | None |

The live shares were measured on one weekday morning, 24 December 2026 ([decision 0039](docs/decisions/0039-live-buses.md)).

**What it cannot tell you:** bus or train fares, seats, boarding rules, the station's reporting cut-off, or cab prices. Those stay "unknown" and are never shown as zero. An auto estimate is offered in Telangana only. Live forecasts can be ten minutes out or more.

## Status

| Milestone | State |
|---|---|
| 1. Deterministic core and offline replay | Complete for the recorded trip |
| 2. Reality checker | Built: delays at each transfer, conditions, feasibility checks |
| 3. Orchestrator, storage and memory | Built: checked tools, confirmations, late-bus recovery, restart-safe sessions, optional memory |
| 4. Web workspace | Built and deployed |
| 5. Progress and location | Built: manual reports and on-device GPS matching. Not yet tried on a real phone |
| Beyond the first plan | Any-town travel, live buses, live map |

[The requirements table](docs/traceability.md) lists what is built, partly built and not built. Ticket import, walk-up rules, alerts and reminders are not built. Tests with a real phone and a screen reader are still to do.

## Run it on your computer

You need Windows, Node.js 24 and npm. In PowerShell, from the project folder:

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
```

```powershell
npm.cmd run workspace
```

Then open http://127.0.0.1:8787. Plan your night, City trips and the Replay lab work straight away. Two parts need more setup:

- **Travel** needs the regional timetables, which state no licence and so are not in this repository. [Timetable data](docs/timetables.md) and [decision 0037](docs/decisions/0037-any-town-engine-and-panels.md) explain the build; the Docker image does it by itself.
- **A language model** is optional. Copy `.env.example` to `.env` and add a provider and key. Never commit `.env`.

To put it online, follow the [deployment guide](docs/deploy.md).

## Test it

```powershell
npm.cmd --offline test
```

This runs the type checks and every test. It needs no network, browser or server.

## Smaller demos

- **Offline page.** Double-click `demo/doorfare.html`. Change **Arrival at Kempegowda** to 04:30:00, then 04:30:01: one second moves the recommended bus from 04:45 to 04:55. Rebuild the page with `npm.cmd --offline run build:demo`.
- **Command line.** `npm.cmd --offline run replay -- --arrival 04:30:01` explains the same recorded trip and its ₹1,045 indicative fare.

The [demo script](docs/demo-script.md) walks through the whole website for a presentation.

## How the code is arranged

| Folder | Job |
|---|---|
| `packages/core` | Times, money, journeys, booked-leg locks. Depends on nothing |
| `packages/reality-checker` | Delays, transfers, feasibility, recovery |
| `packages/timetable` | Reads timetables and searches them |
| `packages/storage` | Saved sessions |
| `packages/agent-orchestrator` | Tools, fact checking, copilot, travel and live views |
| `apps/api`, `apps/web` | The server and the website |
| `research` | The first evidence from the operator's site. Research only, never used by the product |

## Read next

1. [Demo script](docs/demo-script.md)
2. [Requirements](docs/01-Requirements.md) and [their state today](docs/traceability.md)
3. [Decisions](docs/decisions), one file each
4. [Progress log](docs/progress-log.md)
5. [Browser experiment and evidence](research/README.md)

The `.md` files are the source of truth. The older `.docx` copies are stale. Timetable credits and licences are in [NOTICE](timetables/NOTICE.md).

## Decisions from the notebook

These answers come from the design stage and explain the thinking. Some describe features that are not built, such as ticket import and walk-up trips. The status section above says what runs today.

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

Yes, on Tonight, if you turn it on. Location is used only while the page is open. Manual progress remains available without location. Tracking while the phone is locked or the page is closed is outside this scope. The aim is to show the current leg, next stop, remaining stops and next connection; destination alerts are not built. Use the rider’s position to guide that rider. A passenger on a parallel road does not establish the location of a public bus. When GPS is denied, the passenger can choose a stop manually. [Where is My Train](https://play.google.com/store/apps/details?id=com.whereismytrain.android) describes cell-tower positioning onboard. The matcher compares fixes with the stops in your own plan and keeps raw fixes on the device. It assumes no access to another app’s location data or private cell-tower database.

### What does confirmed or inferred tracking mean?

A fresh public record explicitly linked to the right service date and trip confirms the feed association. This says nothing about the ticket. Inferred tracking is a temporary estimate after that link breaks. Keep a small ordered route with the last good fix, recent movement, next stop, timestamps and source. A fresh observation for the same vehicle can support an inference only if direction, plausible movement and route shape agree. If only the timetable remains, display it as scheduled. When data returns, reconcile with fresh trip evidence before restoring the live label.

### What can the copilot tell me about a delay?

If the two schedules disagree, DoorFare shows both and plans from the later arrival. The copilot explains the resulting change using only the tool’s facts and reason codes. If only some fares are known, the traveller sees a subtotal. If all fares are missing, the total stays unknown. DoorFare uses deterministic calculations for arrivals and fares.
