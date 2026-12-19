# DoorFare | Private minor project title review

Extract the ZIP before presenting. Keep `DoorFare-Minor-Project-Proposal.pptx` next to `doorfare-deck.html`. The sample is a **private schedule replay · boarding unverified**. The operator lookup is a disabled research experiment. Data-use review remains open. Do not post the files or run the experiment.

## A ten-minute presentation

Start the PowerPoint slide show with F5, or double-click **doorfare-deck.html** and press F11 in Chrome. Stop at slide 16 for approval. Click **Agenda** on any slide to jump to a section. The extra material answers questions.

- **Slide 2**. Ask which bus still works if the traveller reaches the terminal one second later. Select either terminal arrival. The second state in PowerPoint is slide 41. Select the earlier time to go back or **Continue to the problem** to move on.
- **Slide 7**. Use **Open offline demo**. Some Office policies block local links. Keep those protections on. Open the adjacent HTML yourself and select slide 7 if necessary. Three Chrome captures of real outputs are already on the PowerPoint slide.
- **HTML**. Previous, Next, arrow keys or Page Up and Page Down move between slides. Home and End jump to either end. A opens the index slide. P toggles notes on the same screen, so turn them off before projecting. Use the dropdown for a direct jump. The deck respects reduced motion.
- **Demo**. Enter HH:MM:SS and press Enter or select a preset. Try 04:30:00 and 04:30:01. End with 08:00:01 to show the limit of the sample. Try 24:00:00 to retain the last valid output. Reset returns to 04:37:00. A new session opens with the default. Print with backgrounds enabled and headers off for a static copy.
- **Handouts**. Print one-pager.pdf at A4. The proposal PDF includes all 40 HTML slides at their default settings. speaker-script.md contains the timing, demonstration cues and answers. title-options.md gives the four title choices. claims-ledger.md maps slide IDs to files, commands and dated references.

## Before the review

Edit **deck-config.json**. Keep unconfirmed fields empty. The builder prints missing fields and the slides mark them TO FILL. The given values are Rithwik, B.Tech CSE, VNR VJIET, Hyderabad, expected graduation 2028.

| Key | Detail needed |
|---|---|
| rollNumber | Roll number |
| guideName | Guide's name |
| guideDesignation | Guide's designation |
| departmentName | Official department wording |
| academicYear | Academic year |
| semester | Semester |
| projectDurationWeeks | Agreed duration in whole weeks |
| presentationDate | Date of the presentation |

An empty duration displays “N weeks (to confirm)”. The proposed schedule assumes 14 weeks. Confirm the dates and check the resized phase intervals with the guide, especially for a very short term. Inspect title fit and review privacy again after adding personal details.

## Rebuild locally with PowerShell

Run from the original DoorFare checkout. The ZIP is the presentation folder only. No build tools are needed to present the finished files. Rebuilding needs the project's existing Node 24 and locked TypeScript installation, installed Chrome, and the Codex desktop runtime used here. The bundled tooling supplies Playwright, Artifact Tool, Python, lxml, Pillow and pypdfium2. No new package or product dependency was installed.

The default runtime and Presentations skill paths are in env.mjs and rebuild.ps1. When versions change set `$env:DF_RUNTIME` to the installed runtime's dependencies folder and `$env:DF_PRESENTATIONS` to the installed Presentations skill folder containing container_tools. Close the editable outputs before rebuilding.

```powershell
.\presentation\rebuild.ps1
```

The rebuild stops at the first failing command. A failed build can leave **old** exports on disk. Use the files only after a successful run and visual inspection. The script runs the following steps.

1. `node presentation/facts.mts` runs `npm.cmd --offline test`, reads the source snapshot excluding presentation commits, counts the matrix and modules, assembles the trip and calls the planner. The date of the source review is fixed to the actual research session. Recheck official pages before changing that date.
2. check-facts.mts checks the expected boundaries. bundle.mts re-derives the sample and checks equality and the complete parser. It emits browser copies into ignored build/. The HTML receives only the fields needed by the planner. The browser copies of the sample parser and contract omit inventory and replace source digests with a local marker. Reference keys are reconstructed internally. Calculation and explanation logic use the existing core. This is a presentation experiment, superseded by the planned Task 7 page. It confers no product acceptance.
3. demo.mts and offline.mts test the isolated demo. html.mts builds the single file. `node presentation/offline.mts` drives it offline at both projector sizes and captures the fallback results. Playwright operates only on local presentation files.
4. powerpoint.mts uses the Presentations skill and native editable elements. links.py adds navigation, short fades and descriptions, then checks the exported package. To disable fades select the option to show without animation in PowerPoint or remove transitions on all slides. print.mts makes both PDFs. handouts.mts writes the script, titles and ledger.
5. audit.py renders both PDFs and builds visual contact sheets for every format under build/. Inspect them and the alternate toggle. `node presentation/verify.mts` checks coverage, privacy and contrast. Only the exact five dated reference URLs are exempted from the generic URL ban in the ledger. The HTML itself passes the unmodified privacy check. The script runs the complete repository test suite again.

## Scope of the evidence

The replay and editor rules are testable in software. The saved service calendar, walking conditions, actual boarding and permissions remain separate questions. The demo changes an input to a calculation. It never edits the booked service or purchases anything. The study, the Stage 3 interface and the mobile and model work are proposals. PowerPoint file targets and notes are verified in the package. Test local-link behaviour on the classroom machine or use the offline browser directly.

The cover, numbered guide references and example share the same facts.json and deck-config.json through story.mjs and layout.mjs. Use the latter two for editorial changes that should survive regeneration. A manual edit made only in the PPTX will be replaced on rebuild.
