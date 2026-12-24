# DoorFare · demo script

About ten minutes on the live site, with the recorded night at the end. The longer version with test cases is the walkthrough document given to Rithwik.

## Before you start

1. Open https://door-fare.vercel.app a few minutes early. The free server sleeps, and the first request can take a minute.
2. Give the demo by day if you can. Late at night hardly any TGSRTC bus is tracked.
3. Do a full run once on the same computer and phone. The numbers marked † were checked on 24 December 2026 for a trip on 28 December 2026; another date can give other buses.

**Say first:** "Booking apps sell the bus in the middle. DoorFare plans the whole trip, and no AI ever makes up a time or a fare."

## 1. Travel: any town to any town (3 minutes)

1. Search **Hyderabad → Nizamabad**. Several direct buses and a train appear. † From 08:00, the first is the 08:45 bus, arriving 11:59.
2. Open a bus. Show the day's direct services, the booking links, and "Not published in this timetable" for the fare. **Say:** "We don't have the fare, so we say so."
3. Choose **Already booked**. The other services disappear, and the page says the ticket was not checked.
4. Search **Miyapur → Uppal**. † The metro costs ₹69 with one change of line, and one ticket covers both parts.
5. Type **Hyderbad**, then **విజయవాడ**. Both find the right city.
6. Search **Siddipet → Khammam**. † Two of the three choices warn about a tight change.

## 2. A live bus on the map (2 minutes)

1. Search **Vijayawada → Guntur** for today, starting now. Buses leave every few minutes.
2. Look for a **Live** badge. If the first option has none, try the next one, or a bus that has already started its run. By day about 4 in 10 APSRTC buses are tracked.
3. Open the leg: next stop, minutes late and the age of the signal. Then tap **Show map**.
4. **Say:** "The bus moves only when a new signal arrives. We never guess where it is." The page also says forecasts can be ten minutes out or more.

If nothing is live, show "No signal from this bus" and explain that the page falls back to scheduled times.

## 3. A booked overnight bus (2 minutes)

1. Open **Plan your night**. Panjagutta, bus 8207 at 17:30 from MGBS and arrival at 04:37 are the recorded example.
2. Plan it. † Leave home 16:39, report by 17:00, reach the door 05:20. The fare is ₹1010 plus an unpriced city bus.
3. On **Tonight**, choose **+30 min**. † Only the Bengaluru part changes, and the door moves to 05:41. The booked bus stays fixed.
4. Ask **"What if I miss the city bus?"**
5. Turn the network off and reload. The saved plan still opens.

## 4. Replay lab: how the checking works (3 minutes)

One recorded night, so these numbers never change.

1. **The plan:** leave by 16:00, city bus KBS-3A at 04:55, gate 05:22. Backup 356-M at 05:00. Indicative fare ₹1045.
2. **Running late? → Overnight bus is late → 5 min:** "You'd miss it. Take 356-M at 05:00", gate about 05:27. Then **10 min:** KBS-3A at 05:05, gate 05:32.
3. **Early or late? → 04:30:** the 04:45 bus becomes possible, gate 05:12. The change is labelled what-if. Reset it.
4. **Book the overnight bus:** choose "I've booked this", save, then confirm the lock. Decline once first to show that nothing changes.
5. **Re-plan around a delay → 10 min late:** up to three later buses. Pick one. The booked bus is unchanged. This needs the saved trip from step 4.
6. **Ask "What if I miss the city bus?"** The answer names only the backup, 356-M at 05:00.

## If they ask

| Question | Answer |
|---|---|
| Where is the AI? | It works out what you are asking and phrases some answers. Code computes every number, and a reply with an unchecked number is refused. |
| Can it book? | No. It links to the official sites and never marks anything as booked by itself. |
| Why no bus fares? | The public timetables do not contain them, and we do not copy them from booking sites. |
| How accurate is live tracking? | Usually within about ten minutes, measured on one evening and one morning. APSRTC buses tend to come about 2 to 3.5 minutes earlier than forecast. |
| Is my location stored? | No. It is compared on the phone with your own plan's stops. Only a stop name is sent. |
| What is missing? | Ticket import, alerts, walk-up rules, more states, and tests on a real phone and with a screen reader. |

## Without the internet

Run `npm.cmd run workspace` and open http://127.0.0.1:8787. Travel needs the compiled regional timetables on that computer; live buses and the map background need a network. If all else fails, `demo/doorfare.html` opens with a double-click.
