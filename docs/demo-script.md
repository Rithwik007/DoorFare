# DoorFare workspace · demo script

Start (PowerShell, repository root, after `npm.cmd ci --ignore-scripts`):

```powershell
npm.cmd run workspace
```

Open http://127.0.0.1:8787. The copilot runs on the local rule interpreter unless `LLM_PROVIDER` is set (see `.env.example`).

1. Show the recorded plan: arrive 04:37, KBS-3A at 04:55, gate 05:22, backup 356-M 05:00. Point at the banner "Private schedule replay · boarding unverified" and the Unknown strip.
2. Ask **What if I arrive at 04:30?** → what-if plan: 04:45 bus, gate 05:12; core comparison text explains why.
3. Ask **And at 04:30:01?** → one second later the 04:45 is missed (ready 04:45:01); back to 04:55, gate 05:22.
4. Ask **Back to the recorded plan**.
5. Delay lab, transfer "Intercity bus to local bus": +5 minutes → connection breaks, 356-M at 05:00, gate about 05:26:17 (4 minutes 17 seconds later). +one second holds; the cliff is at 3 minutes one second.
6. Toggle **Carrying luggage + Rain + Late night** → adjusted gauge (assumed rules) beside the original.
7. Feasibility card: score 60, needs evidence, because the terminal reporting cut-off is unknown.
8. Ask **Save this journey** → confirmation sheet. Decline once (revision stays 0), ask again, confirm (revision 1).
9. Press **Lock** on the intercity bus → sheet → confirm → revision 2, padlock on the leg and on the route line.
10. Ask a model-breaking question in your own words; if a configured model writes its own number, the reply is rejected and the checked explanation is shown instead (badge "checked explanation").

Say plainly: schedule replay on one corridor; no live data, no bookings, no seat availability.
