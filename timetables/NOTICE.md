# Timetable data notice

These files are compiled, compressed timetables used by the DoorFare server. They contain stop names, fare zones, timetables and walking times between stops. They contain **no coordinates**: positions were used only while compiling and are not kept (decision 0024, checked by `tools/pack-timetables.mts` and the test suite).

| File | Source | Licence and attribution |
|---|---|---|
| `hyderabad.json.gz` | Hyderabad Metro Rail Ltd. GTFS (1 December 2026) and TGSRTC GTFS (25 September 2026), via Open Data Telangana | Open Government Licence – India; Government Open Data Licence – India. "Contains data provided by Hyderabad Metro Rail Ltd. and by TGSRTC via Open Data Telangana." |
| `bmtc.json.gz` | Unofficial BMTC GTFS by Vonter (github.com/Vonter/bmtc-gtfs), sourced from the Namma BMTC app | Open Database License (ODbL) 1.0. This compiled database is a derivative and is offered under the same licence. "Contains BMTC timetable data from the unofficial bmtc-gtfs dataset by Vonter." Its author warns some timetables are wrong. |

Scheduled data only: no live positions, bookings or seat availability. To rebuild, see `docs/timetables.md`, then run `node tools/pack-timetables.mts`.
