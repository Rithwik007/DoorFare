# Milestone 1 · Offline browser checks

**Rithwik’s sign-off is pending.** Allow about four minutes. Use the same private file for both checks. No server or build is needed. All times below are local on 17 December 2026.

## Check 2 · Change the terminal arrival

1. Disconnect Wi-Fi and Ethernet. Open a blank tab in Chrome or Edge with extensions disabled. Press F12 and choose **Network**. Turn on recording, **Preserve log** and **Disable cache**. Select **Offline** in the throttling menu, select **All**, remove filters and clear the log.
2. Press Ctrl+O and choose **demo/doorfare.html**. The local file is a disk read. Any network request, even one marked failed or blocked, fails the check. Keep the log open through every edit. A location prompt also fails the check.
3. Expect **Private schedule replay · boarding unverified** and **Unknown — reporting cut-off, boarding rights, accessible path, seat availability, terminal cut-off.** The default journey shows both the 04:30 operator listing and the 04:37 static timetable. The later time leaves you ready at 04:52. Expect KBS-3A at 04:55, gate 05:22 and backup 356-M at 05:00.
4. Check the two dates, the evidence labels and the small reason codes. The indicative fare is **4,000 + 97,000 + 3,500 = 104,500 paise (₹1,045 indicative)**. The checkout total is unknown.
5. Tab to **Arrival at Kempegowda**. Replace the value with each input below. Press Enter or **Recalculate** after each change. Compare the summary and the explanation. The page omits zero seconds.

| Input | Ready | Earliest feasible departure | Recommended service | Estimated gate arrival | Backup departure |
|---|---|---|---|---|---|
| 04:30:00 | 04:45 | 04:45 | KBS-3A at 04:45 | 05:12 | KBS-3A at 04:55 |
| 04:30:01 | 04:45:01 | 04:55 | KBS-3A at 04:55 | 05:22 | 356-M at 05:00 |
| 04:37:00 | 04:52 | 04:55 | KBS-3A at 04:55 | 05:22 | 356-M at 05:00 |
| 05:00:00 | 05:15 | 05:15 | 347-C KBS-LMG-CKBR at 05:15 | 05:38:25 | 352-B at 05:20 |
| 08:00:01 | 08:15:01 | — | — | — | — |

### Expected explanations

- **04:30:00** · Arriving at 04:30 leaves you ready at 04:45, so the 04:45 bus gets you to the gate soonest.
- **04:30:01** · Arriving at 04:30:01 leaves you ready at 04:45:01, so the 04:45 bus is one second too early and the 04:55 bus gets you to the gate soonest.
- **04:37:00** · Arriving at 04:37 leaves you ready at 04:52, so the 04:45 bus is too early and the 04:55 bus gets you to the gate soonest.
- **05:00:00** · Arriving at 05:00 leaves you ready at 05:15, so the 05:10 bus is too early and the 05:15 bus gets you to the gate soonest.
- **08:00:01** · No feasible onward bus in this sample. You would be ready at 08:15:01; the latest retained departure is 08:15:00, 1 second too early. This does not mean services have ended.

6. For the last row, confirm the full fare is unknown and there is no backup. Enter **04:30**. Expect the first row again. Enter **24:00**. Expect **Use an hour from 00 to 23. The last valid result is kept.** The recommendation stays at 04:45 with gate 05:12.
7. Choose **Reset**. Expect 04:37 in the field, both original times intact, the ten-minute gate comparison and no error. Recheck the log for zero network requests. Enter **04:30** once more and leave it there for the restart.

## Check 3 · Cold restart

1. Stay disconnected and close the entire browser. Open a fresh private window with extensions disabled. Repeat the Network panel setup from Check 2 before opening the file.
2. Use Ctrl+O to open the same file and press Ctrl+Shift+R. Expect the default 04:37 → 04:55 → 05:22 on opening and again after reload. The prior edit is discarded.
3. Submit **04:30:00** again. Expect the first row, its explanation and the 04:55 backup. Check for zero network requests including failed attempts and no location prompt.

## Browser review on 20 December 2026

Codex ran both checks at Rithwik’s request against the file from commit `c77021b` in Chrome 158.0.8127.108 on Windows. Both passed with Chrome DevTools set to **Offline**, **Keep log** and **Disable cache** enabled, the **All** filter selected and extensions disabled. The machine’s network adapters stayed connected. This run tested browser isolation only.

- **Check 2 passed.** All five rows and explanations matched. The default showed both recorded times and the indicative total of 104,500 paise. The last scenario showed an unknown full fare and no backup. After 04:30, the invalid 24:00 edit kept the 04:45 bus and 05:12 gate estimate. Reset cleared the warning, restored 04:37 and preserved both source times. The log contained one local document read throughout.
- **Check 3 passed.** With 04:30 selected, Codex closed the isolated Chrome instance and confirmed the process exited. A new Incognito instance with a fresh profile showed 04:37 → 04:55 → 05:22 on opening and again after Ctrl+Shift+R. Recalculating 04:30:00 restored the 04:45 bus, 05:12 gate estimate and 04:55 backup. Both log entries were reads of the same local HTML file.
- **Both runs** showed zero external requests, zero failed or blocked requests and no location prompt. The evidence bundle contains twelve screenshots including the Network panel.

The review records Codex’s observations. Rithwik’s acceptance boxes below remain open.

## Record the outcome

- [ ] Rithwik confirms Check 2, including the unchanged result after invalid input and zero requests.
- [ ] Rithwik confirms Check 3, including the cold default, recalculation and zero requests.

Browser and version __________  Date __________  Any discrepancy __________

Leave R16, A05 and Milestone 1 open until both checks are confirmed.
