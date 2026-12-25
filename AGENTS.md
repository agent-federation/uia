<!-- entire-agent:begin -->
Read .entire/agent-guide.md for this repository's workflow, source inspection, and verification guidance.
@.entire/agent-guide.md
<!-- entire-agent:end -->

## Consumer contract (pinned checkout)

A pinned UIA checkout is a dependency, not a test target. Consumers run only the
surface they import (`src/index.ts`, or the built `build/index.js`); this
repository's own suite (`Format, lint, typecheck, test, build` in CI) remains
UIA's gate.

Keep the #92 checkout guarantees intact:

- `.gitignore` excludes `**/node_modules/**/*.test.ts`, so a consumer's test
  runner does not collect test files shipped inside this repository's
  dependencies.
- `tsconfig.build.json` compiles the exported `src/` library with `types: []`
  and without any consumer install; it imports only repository-relative modules
  and Node built-ins.

`tests/unit/consumer-contract.test.ts` is the local regression for both: it
spawns `bun test` from a temporary consumer workspace with a nested pinned
checkout and a failing dependency spec under `node_modules`, then compiles a
copy of `src/` in a directory with no `node_modules`. A full cross-repository
harness of the gateway's suite is out of scope here. See also "Using a pinned
checkout as a dependency" in `README.md`.
