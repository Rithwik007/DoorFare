# DoorFare dashboard redesign

This spec replaces the "dusk to dawn" night-sky site with a clean, light product dashboard. The owner's brief: "a normal clean dashboard … design every element separately, every page, cool animations, real images where needed."

## Principles

1. **The answer first.** Each page opens with the one or two numbers the traveller came for (leave home by, at the door), then the detail.
2. **Calm surfaces, one accent.** A neutral canvas with white cards. Coral marks the brand and the primary action. Status colours only mean status.
3. **Numbers line up.** Tabular figures everywhere, and times are never set in a decorative face.
4. **Motion explains change.** Animation shows that something moved or was recomputed. Values never count up (an intermediate time would be a false time), and everything honours `prefers-reduced-motion`.
5. **Honest by design.** "Scheduled, not live", "booked bus kept fixed" and "unknown" sit next to the values they qualify, not in a footer.

## Tokens

| Token | Value | Use |
|---|---|---|
| canvas | `#F4F5F7` | page background |
| surface | `#FFFFFF` | cards |
| line | `#E5E7EB` | borders, dividers |
| ink | `#101828` | primary text |
| mute | `#475467` | secondary text |
| faint | `#98A2B3` | captions, placeholders |
| sidebar | `#0F1222` | navigation rail |
| brand (coral) | `#F2643A` | primary buttons, active nav, brand marks |
| info | `#3E63DD` | links, focus |
| ok / warn / bad | `#12A150` / `#C27A04` / `#D92D20` | status only |
| bus | `#2E7CF6` | city buses |
| overnight | `#F2643A` | the booked bus |
| walk | `#98A2B3` | walking |

- **Metro lines** keep their own line colours.
- **Shape:** radius 16 px for cards, 10 px for controls; shadow `0 1px 2px rgb(16 24 40 / .06)`, rising to `0 8px 24px -8px rgb(16 24 40 / .18)` on hover.
- **Type:** Geist Variable, base 14 px. Headings 600 weight with tight tracking. KPI values 36 px, 600 weight, tabular.

## Layout

- **Desktop:** a 248 px dark sidebar (logo, five destinations, data status at the bottom) and a top bar (page title, live status chips, primary action). Content sits in a 12-column grid with 24 px gutters, max width 1280 px.
- **Mobile:** a top bar and a bottom tab bar with five destinations. Cards stack.

## Pages

| Page | Purpose | Composition |
|---|---|---|
| Plan your night | Enter the booked bus | Form card in three numbered sections (Where, Your booked bus, Preferences); photo card (Hyderabad Metro) with the value proposition; "how it works" strip |
| Tonight | The plan as a dashboard | KPI row (Leave home, Report by, At the door, Fare); journey progress card (stepper that draws Home → bus station → overnight bus → drop-off → door); timeline card; side column with Bus running late, Where am I (GPS), Ask DoorFare (inline chat) |
| City trips | Any trip on one timetable | Search card with timetable switcher; options as cards with leg chips and an expandable timeline |
| Replay lab | The recorded night with every tool | Recorded plan, re-plan around a delay, progress, what-if, checks and fare cards, plus the copilot |
| Data & privacy | Trust | Sources and licences, photo credits, what is checked and what is not, memory and location controls |

## Motion catalogue

| Element | Motion |
|---|---|
| Page change | Fade and 8 px rise, 300 ms |
| Cards | Stagger 50 ms on first show |
| Journey line | Draws left to right (scaleX), 800 ms |
| KPI value change | Old value blurs out, new value fades in |
| Hover | Card lifts 2 px with a deeper shadow; buttons press to 0.98 |
| Chat | Bubbles rise in |
| Toast | Slides up from the bottom right; auto-dismisses after 4 s |
| Loading | Skeleton shimmer, never a spinner on its own |

## Imagery

Three Commons photos (CC BY-SA, credited in `apps/web/public/images/CREDITS.md` and on Data & privacy): the Hyderabad Metro, the MGBS bus station and a BMTC bus. They are decorative, so they carry empty alt text where the text beside them says the same thing.
