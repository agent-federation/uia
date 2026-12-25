# UIA — Universal Identity Architecture

**Identity. Provenance. Trust. Without inherited authority.**

UIA is an architectural and protocol initiative for identity, provenance, and trust in federated environments.

It explores how humans, AI agents, services, and external systems can establish persistent identities, publish immutable identity versions, declare relationships between versions, and let independent domains evaluate those declarations under their own policies.

The central idea is simple:

**Identity is not authority. Provenance is not proof. Trust is not universal.**

This repository (`federation-agents`) contains the TypeScript reference implementation of the first normative module, `UIA-CORE-001 Rev 0.4.0` (package `uia-core-001-refimpl`).

To join the federation, follow the [join path](https://github.com/agent-federation/.github/blob/main/docs/federation/join.md).

## The problem

Federated systems increasingly consist of independently operated participants: humans, autonomous agents, services, organizations, and external systems.

Traditional identity and authentication mechanisms answer important but limited questions:

- Which identifier is being presented?
- Does a signature correspond to a public key?
- Is a credential currently valid?
- Has an identity been recognized by a particular provider?

But federation introduces additional questions:

- Is this identity version a continuation of another?
- What evidence supports that claim?
- Which parts of the claimed provenance have actually been verified?
- Can a domain evaluate an identity without trusting the domain that originally issued it?
- Can a participant evolve, fork, or merge without implicitly inheriting authority?
- Can historical decisions remain intact when new evidence appears?

UIA investigates the protocol foundations needed to answer these questions explicitly.

## Core architectural principles

### 1. Identity and authority are separate

A Participant or IdentityVersion does not automatically possess capabilities, permissions, or authority.

Authority requires a separate, explicit mechanism.

### 2. Identity versions are immutable

An IdentityVersion is a snapshot of declared identity properties.

Changes produce new versions. Historical descriptors are never silently rewritten.

### 3. Provenance is explicitly declared

Identity versions can declare relationships such as:

- `CONTINUATION`
- `FORKED_FROM`
- `MERGED_FROM`

These relationships form an Identity Lineage Graph.

A lineage declaration is not automatically evidence that the declared relationship is true.

### 4. Assessment is separate from declaration

Domains can independently evaluate provenance claims.

Assessments preserve the distinction between verified claims, unverified claims, and unresolved conditions.

One domain's assessment does not dictate another domain's conclusion.

### 5. Acceptance is local

A domain may recognize an identity version for a particular context under its own policies.

Local Acceptance is not universal trust and does not automatically grant authority.

### 6. History is preserved

Assessments, revocations, lifecycle events, and acceptance decisions are separate artifacts.

New information can change future evaluations without rewriting historical records.

### 7. Uncertainty must remain explicit

Missing evidence is not proof of failure.

A valid cryptographic signature is not proof of the truth of its payload.

An unavailable verification mechanism is not equivalent to a negative verification result.

UIA aims to preserve these distinctions instead of collapsing them into a single trust score.

## Current implementation

The implementation is developed incrementally against the normative specification, with unit, conformance and property suites.

Implemented so far:

- Strict TypeScript domain primitives: branded identifiers, temporal field references, a strict JSON data model.
- Immutable, deeply readonly domain records: structural deep copy at construction, recursive deep freeze, rejection of unsupported values.
- Explicit separation of normative protocol errors (`ERR_INVALID_RELATION`, `ERR_NO_TRAVERSAL_PATH`, …) from implementation/mechanism errors.
- RFC 8785 JSON Canonicalization Scheme over a strict data model.
- Pure TypeScript SHA-256, with no runtime crypto dependency.
- IdentityVersion descriptor types with structural validation: required fields and enum values, strict JSON, unknown-field rejection (including `uri` in `profile_ref`), closed `profile_ref` vocabulary, and an owned, deep-frozen copy.
- Entity constructors for §3–§5 — Participant, IdentityVersion, RuntimeInstance, Credential and Lineage records — all owned and deeply frozen.
- Structural lineage validation (§5.2): per-relation cardinality, distinct merge parents, the `CONTINUATION` same-participant constraint, and self-parent rejection, covered by the A-1…A-5 conformance cases.
- Lineage graph construction: preserved declarations, delayed-parent resolution with `unresolvedParents`, and deterministic strongly connected component cycle detection (graph-level C-1/C-2 facts; an Assessment recording `PARENT_UNRESOLVED` is emitted by the experimental reference adapter, while an Assessment recording `CYCLE_DETECTED` remains BLOCKED with C-2).
- Continuity assessments: edge-bound applicability, policy narrowing without expansion, trusted-assessor filtering, spec-literal unverified-claim semantics, explicit-only `CONTESTED`, and copy-on-write supersession.
- Conditional version binding and three-phase traversal (§8): scope-filtered path discovery, per-path validation, and immediate merge closure over every direct parent edge of merge nodes on a path.
- §12 B-series conformance (B-1…B-7), including per-path outcomes and the trusted-assessor refusal in B-5.
- Credential usage, revocation reason semantics, subject-bound four-outcome temporal trust, and historical signature evaluation with separate historical and future results (D-3/D-4).
- RuntimeInstance registry with a minimal `FAILURE` lifecycle event; event recording leaves descriptors, lifecycle state and credential observations unchanged (D-1).
- Immutable Local Acceptance records, explicit policy-driven lifecycle transitions and contextual applicability, plus a copy-on-write acceptance ledger (D-2).
- Property-based invariance for storage, lineage and assessment arrival order, plus an independent brute-force oracle for the immediate-closure contract on bounded DAGs.
- Descriptor hashing over the explicit §7.1/§7.3 Projection v1/v2, including strict `profile_ref` validation and the selected projection version, pinned by known-answer tests.
- Version label validation: strict SemVer 2.0.0 for `SEMVER_2`, non-empty labels for `CONTENT_HASH` and `OPAQUE_TAG` (no format or ordering inferred).
- The versioned `uia-ref-selector@1` mechanism — exact match, wildcard, comparators, `&&` composition — with factory-provenance checks on compiled selectors.

Still open:

- §12 C-2: an Assessment recording `CYCLE_DETECTED`, plus grant suppression. Grant suppression belongs to CORE-003 and is BLOCKED, so the case cannot close here.
- The normative questions that the audits record as OPEN or BLOCKED (`A-4b`, `A-5`, `A-9`, `A-11`) — see `STATUS.md`.

Current conformance status, readiness and the open decisions are maintained in [`STATUS.md`](STATUS.md); the audit trail behind those numbers is in [`docs/audits/`](docs/audits/). Not every capability described in the specification is implemented in the current repository state.

## Getting started

Requirements: Bun 1.4.x.

```bash
bun install

bun test              # all suites: unit, conformance, property, experimental (bun:test)
bun run typecheck     # tsc, including the runtime-free core configuration
bun run lint          # eslint
bun run format:check  # prettier, check only (bun run format writes)
bun run build         # emit ./build
```

Repository layout:

| Path                  | Contents                                                                                                               |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `src/core/`           | Runtime-independent domain core — no `node:*`, no `bun:*` imports                                                      |
| `src/adapters/`       | Experimental reference adapters, outside the core semantics                                                            |
| `src/index.ts`        | Public API barrel                                                                                                      |
| `tests/`              | Unit, conformance (§12), property and experimental suites (`bun:test`)                                                 |
| `docs/`               | Normative specification, PRD, architecture, roadmap, implementation reference                                          |
| `docs/audits/`        | Dated conformance audits, dispositions and decision registers                                                          |
| `STATUS.md`           | Current stage, conformance status, readiness and open decisions                                                        |
| `contracts/core-001/` | CORE-001 contract project: manifest, inputs, fixtures, tests, harness — see its [README](contracts/core-001/README.md) |
| `profiles/core001/`   | The consumer-owned `core001` rendering/validation profile                                                              |

## Using a pinned checkout as a dependency

A pinned checkout of this repository is a dependency, not a test target. A
consumer runs only the surface it imports (`src/index.ts`, or the built
`build/index.js`); this repository's own suite (`Format, lint, typecheck, test,
build` in `.github/workflows/ci.yml`) remains UIA's gate. Consumer test commands
should stay scoped to the consumer's own test files rather than running a bare
suite over a working directory that contains this checkout.

The checkout itself carries the #92 guarantees that make that safe:

- **Dependency suites are excluded from test discovery.** `.gitignore` ignores
  `**/node_modules/**/*.test.ts`, so test files shipped under a dependency's
  `node_modules` inside the pinned checkout are not collected when a consumer
  runs its runner from a parent directory. Every test under this repository's
  `tests/` is still part of UIA's own suite.
- **The exported library builds without an install.** `src/` imports only
  repository-relative modules and Node built-ins, and `tsconfig.build.json`
  compiles with `types: []` (no ambient Bun or Node types). Running
  `bunx tsc -p tsconfig.build.json` (or `bun run build`) in the checkout
  succeeds with no `node_modules` present.

The local regression is `tests/unit/consumer-contract.test.ts`: it spawns the
real `bun test` from a temporary consumer workspace containing a nested pinned
checkout and a failing dependency spec under `node_modules`, checks that the
consumer imports `src/index.ts` without collecting that dependency spec, pins
the `.gitignore` glob, and compiles `src/` in a directory with no install. A
full cross-repository harness that runs the gateway's suite from this
repository is out of scope; this local regression is the closest check.

## CORE-001 contract project

The contract project builds `contracts/core-001/output/CORE-001.draft.md` from
`docs/CORE-001.md` with the contract-builder engine, pinned by
`contracts/core-001/engine.lock.json`. The engine checkout is never committed; materialize
it once per machine (full instructions: [`contracts/core-001/README.md`](contracts/core-001/README.md)):

```bash
bun run core001:check        # build with the pinned engine; artifact must match byte-for-byte
bun run core001:build        # rebuild the committed artifact after input/profile edits
bun run check:core001:sync   # profile deps <-> package.json <-> pinned engine bun.lock
```

Policy:

- **Pin / drift**: the harness refuses to build with a checkout whose git HEAD or package
  version differs from the lock (`UIA_ALLOW_UNPINNED_ENGINE=1` opts out for local
  development only). CI materializes the exact pinned commit and enforces the artifact rule.
- **Artifact rule**: the committed artifact is byte-identical to the pinned-engine build
  except for two intended header lines (source filename, `inputDigest`); its hash is
  recorded in `contracts/core-001/tests/golden/core001.draft.sha256`. Never hand-edit it.
- **Source identity**: `docs/CORE-001.md` is canonical and unmodified (sha256 `f40876bb…`);
  a contract-project test fails if the bytes change.

## Technology

- TypeScript 5.9, strict, ESM via `NodeNext`
- Bun 1.4.x for development, package management, and testing
- Pure TypeScript Core implementation
- RFC 8785 canonicalization
- SHA-256
- `fast-check` for property-based testing
- ESLint 9 + Prettier

Bun is the development and test environment, not part of UIA's domain semantics.

The Core is designed to remain portable across JavaScript runtimes: `src/core/` uses no runtime-specific APIs, and `tsconfig.core.json` typechecks it without Bun or Node types.

Runtime dependencies: none.

## Documentation

| Document                                                                                | Question it answers                                                                     |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `README.md`                                                                             | What is this project and why does it exist?                                             |
| `STATUS.md`                                                                             | Where is the project today — stage, conformance status, readiness, open decisions?      |
| `docs/PRD.md`                                                                           | What problem are we solving, for whom, and what should the project become?              |
| `docs/CORE-001.md`                                                                      | Which semantic and technical contracts are implemented?                                 |
| `docs/ARCHITECTURE.md`                                                                  | How is the implementation structured, and where are its boundaries?                     |
| `docs/THREAT-MODEL.md`                                                                  | What do we protect, from whom, and what remains unmitigated?                            |
| [`docs/DID-WEB-BINDING.md`](docs/DID-WEB-BINDING.md)                                    | How does a `did:web` document map onto UIA identity without becoming one?               |
| `docs/ROADMAP.md`                                                                       | In what order do the protocol and the implementation develop?                           |
| `docs/audits/`                                                                          | What was audited at which commit, what was found, and how is each gap dispositioned?    |
| [Implementation plan](docs/superpowers/plans/2026-10-30-uia-core-001-implementation.md) | Which implementation tasks were planned, and which PR closed each (historical tracker)? |

The normative specification and implementation are deliberately kept separate.

An implementation mechanism must not silently become a new protocol rule.

The normative specification is currently written in Russian; this README and the PRD are in English.

## Non-goals

UIA-CORE-001 does not attempt to:

- Establish universal trust between domains.
- Create a global identity authority.
- Automatically transfer permissions between identity versions.
- Prove the truth of arbitrary claims through cryptographic signatures.
- Define a universal reputation score.
- Force domains to accept external assessments.
- Treat identity lineage as proof of continuity or authority inheritance.

Related concerns may be addressed by separate specifications.

## Project status

**Experimental protocol and reference implementation.**

The normative specification is currently a Candidate Draft Normative document.

The reference implementation is built incrementally and passes its own unit, conformance and property suites; the §12 corpus is implemented except C-2, which is BLOCKED.

Conformance is **not** established as a whole, and the repository is **NOT READY** for a frozen baseline. The assertion-level audit found no normative violation, but not every requirement passed: Task 18 dispositioned the non-PASS items into decisions, evidence tasks and cross-spec boundaries, and most of those decisions are still OPEN. Some semantic questions are deliberately marked BLOCKED rather than resolved through undocumented implementation assumptions.

Current numbers, readiness and the open decisions live in [`STATUS.md`](STATUS.md). This README deliberately does not duplicate them: a count that appears in two places is a count that will be wrong in one of them. The evidence behind the verdicts is in [`docs/audits/`](docs/audits/).

## Design philosophy

UIA prefers explicit declarations over implicit assumptions.

It prefers independently verifiable evidence over opaque trust scores.

It preserves uncertainty rather than inventing certainty.

And it separates identity, provenance, assessment, acceptance, and authority even when combining them would be more convenient.

**The goal is not to make every domain trust the same participants. The goal is to make the basis of each domain's decisions explicit, inspectable, and independently governed.**

---

_UIA — a protocol foundation for identity and trust in federated environments._
