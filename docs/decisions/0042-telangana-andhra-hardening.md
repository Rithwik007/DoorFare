# 0042 · Making Telangana and Andhra Pradesh solid

**Status** · Accepted fixes; matching limits are defaults pending review. Rithwik asked on 24 December 2026 for these two states to be checked in small detail before more are added.

## How it was tested

- All 33 districts of Telangana, those of Andhra Pradesh, and other well-known towns, both ways from Hyderabad or Vijayawada.
- Every TGSRTC and APSRTC trip for impossible speeds, waits and order.
- 1,799 junk or random requests, malformed addresses and 40 people searching at once, against a throwaway server.
- 55 searches with typos, old names and Telugu script.
- 260 random trips and 330 town-to-town trips in the two states. 891 legs matched the original feeds, apart from 9 metro trains the source gives only as a headway.
- The page: empty and nonsense input, rapid searches, filters, maps and page changes.

## Faults and fixes

1. **One malformed address ended the server for everyone.** A request for `/%` threw outside any handler. Addresses are now read by a function that cannot throw, and any other error in a request answers 500 instead of ending the process.
2. **District towns missed their bus stands.** Anakapalle, Narasaraopet, Bapatla, Adoni, Anantapur, Bhongir and others opened only the railway station, because the feeds spell them differently or the stop shares its place with the station. Names now join when they match apart from spelling within 15 km, or differ by one or two letters within 6 km. A short hand-checked list covers the rest.
3. **Search needed exact spelling.** It now forgives one or two letters in a town or station name, knows more old and short names, and reads Telugu script by its consonants.
4. **Look-alike stops.** 291 groups of stops had the same name and the same "near". Most now name a well-known stop beside them; 60 groups remain.
5. **Garbled names** such as "X ROADtwd Shankarpally" are cleaned.
6. **More impossible trips removed.** A bus that stands over three hours at one stop, or averages under 10 km/h for over three hours, is treated as a source error.
7. **Chained walks.** Two walking links in a row could make a 48 minute hike. A walk now only follows a vehicle.
8. **Dates that do not exist** (31 February) are refused, past dates too, and a page left open past midnight moves to the new day.
9. **Slow answers.** Only the latest search may change the page.
10. **Updates and outages.** A tab left open across an update says that the map could not load instead of going blank; any broken part shows a message with a reload button; the offline copy is never replaced by an error page; a missing script is a 404, not a web page.

11. **Buses just after midnight.** Plan your night refused a 00:30 bus with 45 minutes to report as invalid, because the way there starts the evening before. It is now planned on that evening and the page says so.

## Known limits

- Trips between remote villages can involve long waits. In the sample these were the best the timetables allow.
- Whether buses run as listed is not checked here.
