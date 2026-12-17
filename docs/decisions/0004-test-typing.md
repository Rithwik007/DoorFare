# 0004 · Separate compiler environments for source and tests

**Status** · Accepted for Task 4. The browser-safe source check remains first and unchanged.

| Dependency | Version | Licence | Scope and reason |
|---|---|---|---|
| [@types/node](https://www.npmjs.com/package/@types/node/v/24.10.1) | 24.10.1 exact | MIT | Development only. Check the Node 24 test runner, assertions and TypeScript tests without exposing Node globals to the source project. |
| [undici-types](https://www.npmjs.com/package/undici-types/v/7.16.0) | 7.16.0 | MIT | Transitive declarations required by the Node types. No direct dependency or runtime code. |

The test project extends the core configuration with Node declarations. Keep the source project’s empty ambient types list and host API test. Node runs TypeScript tests directly with native type stripping after both compiler checks. Revisit the pin when the project changes Node major or needs a newer declaration.

**Scope of the test check.** Strict checking covers every new TypeScript test and test helper. The existing JavaScript tests and helper remain unchanged and run under Node. A diagnostic with `checkJs` found unannotated parameters, widened literals and heterogeneous test tables that fail static checking. Migrating those files needs a separately authorised change. The project includes JavaScript for module resolution and leaves `checkJs` off.
