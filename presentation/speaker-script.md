# DoorFare | Title approval talk

1220 spoken words at 120 words per minute with 30 seconds for interaction, rounded up per slide. Allow 10:44.

Use the italic cues silently. In HTML, press P for notes, A for the agenda. Keep this replay private. Private schedule replay · boarding unverified.

## 00:00–00:34 / 1. DoorFare

Good morning. I am Rithwik. I would like your approval for a minor project about a decision people face when an overnight bus arrives in a new city. Suppose I already have my ticket from Hyderabad to Bengaluru. My destination is a college gate. Which bus can I still catch after I get off? Let me show you why the answer depends on a surprisingly small detail.

## 00:34–01:18 / 2. One second. Ten minutes.

*Select the second arrival. Pause over the two gate times. Return to the earlier case before continuing.*

Imagine I reach the terminal at 04:30. The example allows 15 minutes to change buses, including my walk. I am ready exactly when the bus is due to leave. Our rule accepts equality. Now add one second. That same bus leaves before I am ready, so the next option changes. The estimated time at the gate moves from 05:12 to 05:22. This is a boundary in the timetable calculation. A driver may behave differently on the day.

## 01:18–01:59 / 3. Which arrival time should I trust?

In the saved example, a student goes from Punjagutta to CHRIST Central Campus. The student has to reconcile the metro timetable, a ticket listing and the local departures. For the same Bengaluru stop the sources disagree by 7 minutes. Neither records an actual arrival. We keep both, use the later one for the default calculation, and let the student explore the earlier case. A delayed trip also raises a second question. What happens to the part I have already paid for?

## 01:59–02:36 / 4. What other travel tools already do

Google Maps documents combining transit with other modes in supported places. The redBus site handles intercity ticket sales. Transit documents offline planning using schedules. These are useful capabilities. An unverified cell means the particular page I checked did not establish the feature. It would be unfair to claim the product lacks it. My project asks a narrower question. Can I preserve the traveller’s declared commitment while explaining which alternative now reaches the gate soonest?

## 02:36–03:14 / 5. Keep the booked leg. Explain the change

The contribution is a set of rules that we can test together. The rider identifies the service to keep. The planner can change a local connection without overwriting that service. It records time beyond midnight against the original service day. It checks the final walk before ranking arrivals and preserves missing fares as unknown. If two edits conflict, the stale edit fails. We can replay the same inputs and explain exactly which rule changed the answer.

## 03:14–03:55 / 6. From Punjagutta to the campus gate

*Trace the left column, then the right. The overnight bus straddles two dates.*

Read this as one journey. We leave the street near Next Galleria Mall and allow for station entry. The metro and a short walk take us to Mahatma Gandhi Bus Station. We travel overnight and use the later schedule in Bengaluru. The transfer allowance already includes the walk between stops. The local bus takes us to Muneshwara Devasthana. From there we walk to Gate 1. The fare figures combine published references with a recorded listing, so the indicative total is 104,500 paise.

## 03:55–05:02 / 7. Which bus can I catch now?

*In slide show view select Open offline demo. If PowerPoint blocks local links, open doorfare-deck.html and jump to 7, or use the three results on screen. Try the presets in order. Enter 24:00:00, then Reset. Return to slide 8.*

Let us change the arrival together. I will try 04:30 and then add one second. Notice that the recommended bus changes and the original trip stays intact. Now try 05:00. A different route reaches the gate sooner. The final preset moves beyond the available departures in our sample. We cannot infer that all buses have stopped. If I type an invalid hour, the previous valid result stays on screen. Reset returns to the later timetable. The calculation runs locally with the network disabled.

## 05:02–05:39 / 8. One calculation serves both clients

The build checks the saved source files before using their timetable rows. The TypeScript library takes validated values as inputs. It has no dependence on a browser, a server clock or a provider connection. Booking locks and safe retries belong to that library. Our command and this presentation call the same planner and explanation functions. The dedicated passenger page is still pending. The presentation lets us review the interaction before investing in that page.

## 05:39–06:19 / 9. Why start with TypeScript?

I compared a native Android stack, a Python service with a web client, and TypeScript on both sides. TypeScript lets us run the same decision logic in a browser with no server. The compiler and Node types are the only direct development packages. I propose React and Vite for the passenger interface. A small Node service could supply plan data while the transfer calculation stays local. A graph engine and spatial database can wait until a wider network justifies them.

## 06:19–06:58 / 10. What has passed so far?

The test count comes from a fresh run. One stateful test exercises 500 repeatable command sequences. For example, it retries a request after another edit and checks that a locked leg stays unchanged. These sequences belong to one test, so I count them separately. The traceability matrix also includes work that has not started. The demonstration checks another property directly by running the browser offline and counting requests. None of these checks measures performance on the road.

## 06:58–07:37 / 11. Where the minor project ends

I am asking for approval through Stage 3. We already have the data review, the journey contracts and the command-line explanation. Stage 2 remains open because its own page still needs a disconnected restart check. Stage 3 would add a passenger-facing editor and saved plans. I propose a limited study alongside that work. A larger field pilot, phone tracking and predictive models have different data and permission requirements. I would keep them for a possible major project.

## 07:37–08:13 / 12. Work plan for N weeks (to confirm)

The duration still needs confirmation. I propose reviewing the data boundary before expanding the interface. Next I will demonstrate the standalone page with the network disconnected. Then I can connect the passenger editor and test changes around a locked leg. I will bring the task sheet and consent process back for review before recruiting anyone. The closing review will include the code, a reproducible demonstration and a report that includes unsuccessful cases.

## 08:13–08:53 / 13. Can students make a better connection?

For each paired plan I will give the participant the same constraints using existing apps and DoorFare, alternating the order to reduce practice effects. I will time the decision and ask how confident they are about their next action. With consent I will record wrong stops and missed connections on volunteered or accompanied trips. I will report paired differences and preserve failures and unknown outcomes. These are learning targets. They cannot establish citywide accuracy or a statistically reliable benefit.

## 08:53–09:29 / 14. What could make the advice wrong?

I cannot verify the reporting deadline at the terminal or the walk between actual bays. The retained service calendar also has limits. I will flag those gaps and record what the field checks show. The research lookup stays disabled pending permission. This demo asks for no location or passenger identity. If data reuse is refused, I will keep this material private and seek an authorised replacement before any wider evaluation or distribution.

## 09:29–10:06 / 15. What I will submit

My submission will let an examiner reproduce the main transfer, change the time and inspect the explanation. The passenger interface will show the consequences of an edit before accepting it. I will include an evaluation report that separates a software failure from missing evidence. If a timetable lacks a required field, the report will show that limitation. Ticket purchases and payments remain with the operator. The project supports a decision on one corridor.

## 10:06–10:44 / 16. Which title should we approve?

*Pause for approval. Use Agenda for questions. The appendix is outside the timed talk.*

I recommend the opening title because it states what the traveller needs to preserve and where the calculation runs. The alternatives emphasise explanation, safe edits or the full door-to-door journey. Could we agree on the title and the boundary through Stage 3? I would also like your guidance on data permissions, how often to review the work and whether the proposed paired comparison is appropriate. Once those decisions are clear, I can plan the next demonstration.

## Questions the guide is likely to ask

**1. Is this just Google Maps?**

Google documents mixed modes. Our test asks whether a locked trip survives a change and whether a student can explain the next bus.

**2. What is the contribution?**

One repeatable test links an overnight timetable conflict to the final arrival while a booked leg stays fixed.

**3. Where do the data come from?**

A saved operator listing, timetable extracts and walking estimates. Reuse rights remain under review. Keep this example private.

**4. Why a minor project?**

One corridor and one change of arrival time make a small study feasible. Wider coverage and mobile tracking need separate evidence.

**5. How will you evaluate it?**

Use paired tasks against the same trip in existing apps. Record time, errors, confidence and observed misses separately.

**6. What if a source changes?**

A digest mismatch stops the build. Review the new source, its rights and the expected trips before replacing the sample.

**7. Why defer OpenTripPlanner?**

A direct scan covers these retained departures. Compare a routing engine when additional paths or transfers need a graph.

**8. Why TypeScript before Android?**

One calculation runs in Node and the browser. The web demo needs no phone permissions. A native port would need parity tests.

**9. What could invalidate the result?**

A closed path, a different service calendar or a reporting rule could break the transfer. Record unknowns and check them on site.

**10. Can the guide reduce the scope?**

Keep one transfer and its explanation. Cut optional edits or the API before cutting offline checks or consent.

**11. What already works?**

Run npm.cmd --offline test and npm.cmd --offline run replay. The command checks identity and transfer cases before printing.

**12. Why disable the operator lookup?**

Its permitted use remains unverified. A recorded listing cannot establish current availability. The demo uses local data.

**13. How do you know I booked?**

The user can declare a commitment. The lock protects the plan locally and makes no claim about a valid ticket.

**14. Why use this transfer allowance?**

It is an assumption that includes the walk. Compare it with consented observations before relying on it for advice.

**15. What if no bus qualifies?**

Report the end of the retained sample. Other services may exist outside the data. Never turn missing data into a fare of zero.
