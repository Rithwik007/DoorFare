# 0040 · A real map with the live bus on it

**Status** · Accepted for the map (Rithwik asked for a real-time map on 24 December 2026). Details below are defaults pending review.

## Context

DoorFare had only schematic diagrams, and decision 0039 deliberately avoided vehicle positions. Rithwik wants to see the bus on a map. This replaces the "schematic, not geographic" rule of the handoff for the Travel page, and point 2 of decision 0039 ("no positions") for a trip whose map is open. Decision 0009 stands: no coordinates in tracked files.

## Decision

1. **Map images from OpenStreetMap**, shown with Leaflet 1.9.4 (BSD-2-Clause, no dependencies, served from our own site; types from @types/leaflet 1.9.23, MIT, development only). The [tile policy](https://operations.osmfoundation.org/policies/tiles/) asks for visible credit, a normal Referer and no bulk or offline downloading. The credit is always shown, no referrer policy is set, and the offline worker ignores other sites. The service is best effort: if images do not load, the route is still drawn. A busy public launch would need its own tile provider.
2. **Loaded only on request.** The library and map images load after someone taps "Show map". OpenStreetMap then sees that visitor's internet address and the area shown, which the Data page says. The content policy allows images from that one host and nothing else.
3. **The real road.** The feeds include road shapes. The image build writes them with stop positions to `data/compiled/india.geo` (41 MB, git-ignored). The server keeps only its index in memory and reads one trip's line from disk. In 6,000 random trip sections, every bus and metro section had a usable line except 29 of 2,371 for APSRTC. Sections without one, and all trains (that feed only joins stations), are drawn dashed and said to be so.
4. **Bus position.** Fetched only while a map is open, shared and held for 20 seconds in memory, never stored or logged. Only vehicles on a named trip are read; number plates are not. A position is sent only when the leg's live state is trusted under decision 0039.
5. **Honest movement.** The marker shows where the bus was last heard, with the age of the signal, and moves when a new one arrives. It is never moved by guesswork. In the recording of 23 December the middle gap between signals was 6.8 minutes, so it moves every few minutes, not continuously.
6. **Following.** The first view holds both the bus and the route; "Follow bus" keeps it centred; full screen works on phones. Reduced-motion settings are respected.

## Checked

- A running APSRTC bus moved on the page by itself twice in 104 seconds, as new signals arrived.
- Desktop and phone widths, full screen, follow, and the credit in view.
- The local server peaked at 366 MB with maps open (269 MB before). The free host has 512 MB, so another large network needs a memory check first.

## Not done

- Live positions for trains, metro, Karnataka and Maharashtra buses: no source.
- The operators have not been asked for permission to show positions. The publisher allows use in apps with credit and says raw positions belong to the operators. Ask them before a public launch.
- The visitor's own position is not drawn on the map.
