# 0012 · Web workspace and disconnected calculation

**Status** — Accepted by Rithwik on 20 December 2026.

**Context.** Rithwik’s original brief mentioned Next.js. He has accepted Vite instead. [0001](0001-technology-stack.md) selected React and a later Node API. [The skills log](../skills-log.md) deferred Vite. The [browser experiment](../notes/browser-packaging.md) ran a nine-module probe. The full sample, interface and cold restart remain unproven.

**Options.** Keep the standalone page for M1. For M4 compare React with Vite against Next.js. [Next.js supports static exports](https://nextjs.org/docs/app/guides/static-exports) (checked 2026-12-19). A required server runtime would be an incorrect reason to reject it. The proposed single workspace has no need for a second application framework or server rendering.

**Decision and pins.** Use [React 19.2.6](https://raw.githubusercontent.com/facebook/react/v19.2.6/packages/react/package.json) and [React DOM 19.2.6](https://raw.githubusercontent.com/facebook/react/v19.2.6/packages/react-dom/package.json) for shared chat and timeline state, [Vite 7.3.2](https://raw.githubusercontent.com/vitejs/vite/v7.3.2/packages/vite/package.json) for the [static build](https://vite.dev/guide/build) and [Tailwind CSS 4.1.18](https://raw.githubusercontent.com/tailwindlabs/tailwindcss/v4.1.18/packages/tailwindcss/package.json) for styling. All four manifests list MIT, checked along with the build guide on 2026-12-19. These are review pins. Recheck compatibility and maintenance before installing anything. Defer the [CSS integration plugin](https://tailwindcss.com/docs/installation/using-vite) (guide checked 2026-12-19, exact plugin pin unverified).

**Consequences.** Keep the connected Node API separate. For disconnected use, produce a self-contained HTML artifact with local styles, an inline executable bundle and the permitted sample. Reject external assets, runtime imports and remote fetches. A static build alone does not prove this. M1 calls core directly. The M4 offline entry uses the portable orchestrator with no server, database or model. Supply inputs locally and disable durable saves. Reopen from `file://` with the network disabled, edit, reset and compare facts and reasons to replay with zero network attempts.

**Scope.** M4 packaging still requires dependency review. M1 delivery and M2 arithmetic remain independent.
