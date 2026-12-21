# 0020 · Local tool contracts

**Status** · Applied in Task 14. Checked 2026-12-21.

## Why Zod?

Pin [Zod 4.6.7](https://github.com/colinhacks/zod/releases/tag/v4.6.7) (MIT) as the sole new runtime dependency of `@doorfare/agent-orchestrator`. Strict input and result validation and [JSON Schema generation](https://zod.dev/json-schema) from one definition let the local host reject unsupported data and keep a consistent catalogue. The [npm registry](https://www.npmjs.com/package/zod/v/4.6.7) reported this exact stable version and licence. [Zod’s requirements](https://zod.dev/) specify strict mode and TypeScript 5.5 or newer. Keep TypeScript 5.9.3 and inherit all strict flags from core. Only this Node package needs Node ambient types in production. Keep core and checker free of third-party imports.

## Local scope

Use the public type union exported by core to generate runtime explanation codes. Compare that projection with the public type in tests. Import the checker’s runtime sets directly. The catalogue uses `z.toJSONSchema` in input mode. Changing the catalogue requires explicit snapshot review.

Use host-supplied owner and session keys, a monotonic local counter and Node SHA-256 for deterministic opaque handles. They identify local records only and grant no authority to write. Proposal commands use the core wire format. The tools never submit them. Bind each proposal to its reviewed revision and reject represented scenarios, including an edit equal to the recorded clock reading. Task 16 owns human confirmation.

The retained sample supports one corridor. With supplied conditions, test readiness at zero delay against the retained timetable using the same eligibility rules as [0019](0019-independent-delays.md). Never infer live eligibility, boarding or fare verification. Treat all returns as local until Task 15 controls disclosure.
