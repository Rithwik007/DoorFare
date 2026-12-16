# Offline browser packaging experiment

**Task 3 result** · The core at `f18b71c` ran from a single local HTML file in two installed browsers. Use the existing TypeScript compiler with a small private module table for the first Task 7 build trial. No package, browser or driver install was needed. This recommendation is limited to the current nine local modules.

## What ran

I generated both probes outside the repository on Windows, using Node 24.16.0. Each page contained a single inline script, a restrictive content security policy and the same checks. No server, research file, UI, sample loader or provider was involved. The byte counts include the probe and HTML wrapper.

| Trial | How it resolves imports | HTML bytes | Chrome 158.0.8127.108 | Edge 159.0.4402.55 |
|---|---|---:|---|---|
| TypeScript 5.9.3 | Emit ES2022 CommonJS per source. Give each module a private factory, scoped exports and an in-memory resolver keyed by its relative path. Cache exports. | 29,089 | 2/2 | 2/2 |
| Node type stripping | Strip types, then recursively replace the remaining static relative imports and re-exports with base64 JavaScript data URLs inside one module script. | 152,293 | 2/2 | 2/2 |

The strip-only entry still contained relative imports. Node also emitted an experimental-feature warning. The extra rewrite worked for this acyclic graph, but it duplicates shared modules in the file, needs data scripts allowed by policy and depends on recognising the exact import syntax. The compiler route emits a local resolver inside the wrapper. The browser needs no Node globals. Neither approach needs an extra build dependency. No separate bundler was installed or benchmarked.

## Offline check

The already-installed Playwright 1.62.1 driver was used only in scratch. For each file I opened two separate headless browser contexts per browser with offline mode enabled, service workers blocked and HTTP(S) attempts intercepted as failures. Each navigation started from a `file://` URL. I checked page errors, console errors, request protocols and the exact result. Each of the eight runs recorded just `file:` and returned the same vector.

```json
[false,"103020","2026-12-17",false,"indicative-mixed",104500,null]
```

In order, the browser reported offline, 28:37 retained its full seconds and rendered on 17 December, 04:30:01 missed 04:45 with a 900-second allowance, the three example amounts preserved their mixed basis and paise sum, and the scenario age stayed unknown.

## What Task 7 still has to prove

Type-check before emitting. Reject unexpected imports, path collisions, unsafe inline closing tags and unresolved references at build time. Keep untrusted text out of executable markup. Verify a reproducible build and check the actual page against replay results after disconnecting the device and closing and reopening the file. Include edits, recovery from invalid input, reset, explanations and zero external requests. Repeat against the final graph before deciding whether a reviewed bundler is warranted.

Browser-context isolation is narrower than a disconnected device. Both browsers use Chromium. Firefox, Safari, the final UI, full data size, all core tests in a browser, accessibility and launch performance remain unverified. Only this note is committed from the experiment.
