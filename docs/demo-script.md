# DoorFare · demo script

## Door to door (main flow)

1. Open the app: "Door to door" is pre-filled with the recorded trip (Panjagutta → bus 8207 17:30 from MGBS → Kempegowda 04:37 → Muneshwara Devasthana).
2. Press **Plan door to door**: leave home 16:39, Red line to MGBS, out by 17:00; booked bus kept fixed; KBS-3A 04:55; at the door 05:20; ₹1010 + unpriced city bus.
3. **Bus running late? +30 min**: only the Bengaluru part changes (352-B 05:20 → 05:41); the original arrival is struck through.
4. **City trips**: Hyderabad metro + buses in one search (Mehdipatnam → MGBS via 65M and the Red line).

## Sample night (recorded replay)

```powershell
npm.cmd run workspace
```

Open http://127.0.0.1:8787. With no `.env`, the copilot is the built-in rule interpreter. Put `LLM_PROVIDER=groq` and `LLM_API_KEY=...` in `.env` to use a real model.

1. **Hero:** leave by 16:00, at the gate 05:22 next morning, KBS-3A at 04:55, backup 356-M at 05:00, ₹1045 indicative.
2. **Your night:** scroll the ribbon from dusk to dawn. At Kempegowda: "Tight connection, about 3 minutes to spare after allowing 15 minutes to change". Point out that the bus listing (04:30) and timetable (04:37) disagree and the plan uses the later time.
3. **Running late? → Overnight bus is late → 5 min:** "You'd miss it. Take 356-M at 05:00, gate about 05:27." Then **10 min:** KBS-3A at 05:05, gate 05:32.
4. **Bus early or late? → 04:30:** the hero switches to the what-if, 04:45 bus, gate 05:12. Reset.
5. **I've booked this** on the overnight bus → "Save this trip first?" → Save → "Keep this leg fixed?" → confirm → badge "Booked · kept fixed". Decline once first to show nothing changes.
6. **Ask:** "What if I miss the city bus?", "How much will it cost?". With a model configured, show that an invented number is rejected and the checked explanation appears instead.
7. **What we checked / Fare:** plain checklist and the indicative fare; what we can't confirm.

Say plainly: one recorded trip, schedule replay, no live tracking, bookings or seats.
