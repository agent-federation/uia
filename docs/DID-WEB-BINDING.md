# UIA — `did:web` Binding Profile

**Status:** Draft — design profile and adapter contract. Specification only; no resolver or DID trust is implemented in UIA core.
**Revision:** `0.1.0`
**Scope:** Interoperability adapter that maps a W3C `did:web` document onto existing UIA-CORE-001 identity artifacts.
**Normative base:** `UIA-CORE-001 Rev 0.4.0` (§3.1, §3.2, §3.2.1, §4.2, §4.3, §4.4, §7.1, §7.3, §9).
**Related:** `agent-federation/.github#47` (Participant Profile), `agent-federation/.github#77` (onboarding), `agent-federation/.github#78` (profile v0), `agent-federation/uia#95` (`profile_ref`), `agent-federation/uia#96` (this profile), [`THREAT-MODEL.md`](./THREAT-MODEL.md) T-20.

## 0. Purpose and non-goals

UIA owns identity: `ParticipantRecord`, `IdentityVersionDescriptor`, `CredentialDescriptor`, lineage,
revocation, §7.1/§7.3 hashing and `LocalAcceptanceRecord` (CORE-001 §3, §4, §7, §9). External agent
ecosystems publish `did:web` documents and expect peers to resolve them. A `did:web` document is
controlled and rewritten by the domain owner; a UIA identity version is immutable. This profile lets a
participant that already has a `did:web` present it **without either side giving up its model**.

This profile is an **interop adapter**, not a change to UIA identity:

- It adds no fields to `ParticipantRecord`, `IdentityVersionDescriptor`, `CredentialDescriptor`,
  `LineageLink`, or any other CORE-001 record.
- It creates no authority, grant, capability, trust score, or automatic admission. Resolving a DID is
  never acceptance; onboarding still goes through `.github#77` and local policy.
- It does **not** implement a resolver in this repository. It defines the mapping, encodings, failure
  behaviour and fixtures an implementation must satisfy.
- It does not describe a DID document as an immutable trust root. The DID document is a mutable
  resolution input; the immutable UIA identity version, its §7.1 hash, revocations and local acceptance
  history are what make changes visible.

Normative keywords MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are used as in CORE-001 §0.2. A
requirement in this document applies to an implementation that claims this binding profile; it does not
modify CORE-001. Where this profile and CORE-001 disagree, CORE-001 wins.

## 1. Terminology

| Term | Meaning in this profile |
|---|---|
| UIA identity artifacts | `ParticipantRecord`, `IdentityVersionDescriptor`, `CredentialDescriptor`, `LineageLink`, `CredentialRevocationRecord` and `LocalAcceptanceRecord` as defined by CORE-001. |
| DID / `did:web` | A W3C Decentralized Identifier of the `did:web` method; its DID document is fetched from the controlling domain and may be rewritten by that domain. |
| DID document | The resolved JSON document for a DID. It is mutable input, not a trusted identity anchor. |
| Binding declaration | The adapter-level artifact this profile defines in §2.1. It names the DID, the UIA participant/version and the digest of the DID document. It is not a CORE-001 record. |
| Binding verification | Checking that the DID document, the binding declaration, the UIA records and the profile are mutually consistent under this profile. It produces evidence, not acceptance or authority. |
| `home_domain` | `ParticipantRecord.home_domain` (CORE-001 §3.1), the domain that homes the participant and from which the profile is retrieved (CORE-001 §3.2.1). |
| Participant Profile | The v0 declaration of `.github#47`/`#78`: role, interfaces, capabilities, constraints. It establishes no identity, contains no keys and grants no authority. |
| Park / worker | A delegated-path domain (`park`) and a participant homed under it (`worker`), following `.github#77` §4. |
| Local acceptance | A `LocalAcceptanceRecord` (CORE-001 §9.1) made by one domain for a context. It is local, never universal, and never authority. |

Two invariants are repeated because they are easy to violate: **a DID document never becomes a trust
root**, and **DID resolution alone never admits a participant** (`.github#77`).

## 2. Binding model

A binding relates exactly one `did:web` DID to one immutable UIA identity version. The adapter inputs are:

1. the presented DID string;
2. the DID document fetched for that DID (§3);
3. the **binding declaration** (§2.1);
4. the `ParticipantRecord` and `IdentityVersionDescriptor` (and, where relevant, lineage and
   `CredentialRevocationRecord` records) already obtained or accepted through the UIA path;
5. the Participant Profile bytes when the descriptor carries a profile source (§4);
6. for a delegated path, the park's records and park-signed delegation statement (§5);
7. the verifier's persisted high-water mark (§6).

Every input is untrusted at the adapter boundary and MUST be validated with the UIA record validators
before use. The adapter MUST hand validated domain values to callers and MUST NOT mutate UIA records.

### 2.1. Binding declaration

The binding declaration is an adapter artifact. Its **content** is defined here so mapping is testable;
its **placement, transport and authentication** are unresolved — see Open Question 1. It MUST be strict
JSON (UTF-8, duplicate member names rejected, unknown fields rejected) and have exactly these fields:

```json
{
  "binding_version": "0.1.0",
  "did": "did:web:agent.example",
  "home_domain": "agent.example",
  "participant_id": "participant:agent.example",
  "identity_version_id": "idv:agent.example@1",
  "uia_descriptor_ref": "urn:hash:sha256:<64 lowercase hex>",
  "uia_descriptor_projection": "v2",
  "did_document_digest": "urn:hash:sha256:<64 lowercase hex>"
}
```

| Field | Requirement |
|---|---|
| `binding_version` | Closed in this revision: exactly `"0.1.0"`. |
| `did` | The exact `did:web` string presented by the caller; MUST equal the DID document's `id`. |
| `home_domain` | Canonical lowercase DNS host and optional port (`host` or `host:port`); MUST equal the controlling domain derived from the DID and `ParticipantRecord.home_domain`. |
| `participant_id` | MUST equal both `ParticipantRecord.id` and `IdentityVersionDescriptor.participant_id`. |
| `identity_version_id` | MUST equal `IdentityVersionDescriptor.id`. |
| `uia_descriptor_ref` | UIA §7.1/§7.3 descriptor hash: `urn:hash:sha256:` plus the 64 lowercase hex SHA-256 digest of the selected descriptor projection. |
| `uia_descriptor_projection` | `"v1"` or `"v2"`; MUST match the descriptor shape: `"v2"` iff `profile_ref` is present, otherwise `"v1"`. A digest from one projection MUST NOT confirm the other (CORE-001 §7.3). |
| `did_document_digest` | `urn:hash:sha256:` plus the 64 lowercase hex SHA-256 digest of the RFC 8785 JCS canonicalization of the parsed DID document (§2.2). |

The declaration is a **claim**, not signed evidence, unless the placement selected under Open Question 1
provides its own authentication. It MUST be obtained from a channel trusted at least as much as the
channel that supplied the expected UIA descriptor hash. Fetching the declaration, the DID document and
the profile from the same unauthenticated domain on first contact makes them mutually consistent, not
independent.

### 2.2. Hash and reference rules

- **Descriptor reference.** Recompute the descriptor hash with the UIA §7.1/§7.3 rules. A descriptor
  without `profile_ref` hashes with Projection v1 (the eight fields `id`, `participant_id`,
  `version_label`, `version_scheme`, `declared_protocols`, `public_credentials`, `lineage`,
  `published_at`). A descriptor with `profile_ref` hashes with Projection v2 (v1 plus `profile_ref`).
  The projection is selected from the descriptor, never from the binding; the two MUST agree. The
  reference implementation's `descriptorProjection`/`descriptorHash` are the mechanism; no second
  canonicalization or hashing scheme is introduced.
- **DID document digest.** Parse the fetched DID document as JSON, then compute SHA-256 over its RFC 8785
  JCS canonicalization and format it as `urn:hash:sha256:<lowercase hex>`. The whole parsed document is
  covered, including `service`, `controller` and unknown extension members: any change to the document
  changes the digest. A byte-different document with the same digest is not a second representation the
  adapter may pick between; the parsed value canonicalizes once.
- **Binding back to UIA.** `uia_descriptor_ref` is the binding's reference to the immutable UIA identity
  version; `did_document_digest` is the binding's pinned reference to the DID document; `profile_ref`
  (inside the descriptor) is the descriptor's reference to the profile bytes. A change to any of them is
  a different version or a rejected binding, never a silent update.

### 2.3. Identity mapping

- The **controlling domain** is the first method-specific-id segment of the DID, percent-decoded: the
  host with optional `:port`. For `did:web:agent.example`, it is `agent.example`; for
  `did:web:agent.example%3A8443`, it is `agent.example:8443`.
- The controlling domain MUST equal `ParticipantRecord.home_domain` and the binding's `home_domain`.
  The path of a `did:web` identifier is never part of `home_domain`.
- `home_domain` for a DID-bound participant MUST be canonical: lowercase ASCII DNS labels
  (`[a-z0-9-]`, labels 1–63 characters, no leading or trailing hyphen, total host length ≤253), no
  trailing dot, optional `:port` in 1–65535. IP literals, userinfo, schemes, paths and trailing dots are
  not valid `home_domain` values in this revision. Host comparison is ASCII case-insensitive on DNS
  labels, but the declaration and record store the canonical lowercase form; a mismatch after
  normalization is a mapping failure.
- `ParticipantRecord.kind` is not restricted by this profile. `issuer_domain` on a credential is not
  required to equal `home_domain`; it names the domain that registered the credential and does not
  establish trust (CORE-001 §4.2).
- An unknown DID (no participant, descriptor or binding, or a DID shape not supported by §3.1) is
  `did_unknown`. The adapter MUST NOT create a `ParticipantRecord`, an `IdentityVersionDescriptor`, a
  `LocalAcceptanceRecord` or any other UIA record for an unknown DID.

## 3. DID retrieval and DID document requirements

### 3.1. Supported `did:web` shapes and retrieval

This revision supports exactly two shapes:

1. **Direct:** `did:web:<domain>` — no path segments.
2. **Delegated:** `did:web:<park-domain>:agents:<name>` — exactly two path segments, the first exactly
   `agents`, the second a non-empty percent-encoded name (§5).

The method-specific id is split on `:`; the first segment is the controlling domain (with `:` encoded
as `%3A` for a port), and any remaining segments are path segments. Each segment is percent-decoded;
invalid percent-encoding, empty segments, `.` or `..`, `/` or `\`, NUL or control characters are
rejected. `query` and `fragment` are not valid in `did:web`.

Resolution URLs, following the `did:web` method:

| DID | URL |
|---|---|
| `did:web:agent.example` | `https://agent.example/.well-known/did.json` |
| `did:web:agent.example%3A8443` | `https://agent.example:8443/.well-known/did.json` |
| `did:web:park.example:agents:alice` | `https://park.example/agents/alice/did.json` |

Retrieval MUST use HTTPS only for every domain (no HTTP fallback, even for localhost), with no
redirects, no userinfo, bounded size and time, and DNS/private-address/SSRF protections supplied by
local policy (`.github#77`/`#78`). The adapter MUST NOT follow a different host or path than the derived
URL.

- Host resolution failure → `did_dns_failure`.
- TLS negotiation or certificate validation failure, or a downgrade/non-HTTPS requirement →
  `did_tls_failure`.
- HTTP 404/410 → `did_unknown`.
- Other retrieval failure (redirect, non-success status, timeout, size limit, non-JSON) → `did_document_invalid`.
- A DID that does not match the two shapes, is not `did:web`, or has no known UIA participant/binding →
  `did_unknown`.

### 3.2. DID document structure

The DID document MUST be a JSON object with:

- `id` exactly equal to the presented DID;
- top-level `controller`, if present, equal to the DID (a single string, or an array containing only the
  DID); any other controller is unsupported in this revision and rejected as `did_document_invalid`;
- a non-empty `authentication` array. Each entry is either a string referencing a `verificationMethod.id`
  or an embedded verification method object; every referenced id MUST exist locally in the document.
  Only the `authentication` relationship is mapped by this revision; other verification relationships
  are not used for binding (they remain covered by the document digest);
- `verificationMethod` objects with unique `id`s. Each method used by `authentication` MUST have:
  - an absolute id of the form `<did>#<fragment>` with a non-empty fragment;
  - `controller` exactly equal to the presented DID;
  - one supported type/key-material pair:
    - `type: "JsonWebKey2020"` with `publicKeyJwk` (JWK conversion, §3.3);
    - `type: "Ed25519VerificationKey2020"` or `type: "Multikey"` with `publicKeyMultibase`
      (multibase conversion, §3.3).

A method with another type, both key-material fields, neither field, a non-self controller or a
malformed id is `did_document_invalid`. Methods not referenced by `authentication` are not used for
binding but still contribute to the document digest.

### 3.3. Key mapping and pinned encodings

The canonical UIA representation is the pair
`(algorithm_family, public_key_canonical)`. This revision supports **Ed25519 only**:

- `algorithm_family` MUST be exactly `"ed25519"` (lowercase, case-sensitive).
- `public_key_canonical` is the raw 32-byte Ed25519 public key encoded as **unpadded base64url**
  (RFC 4648 §5): exactly 43 characters from `[A-Za-z0-9_-]`, no `=`, decoding to exactly 32 bytes, and
  re-encoding to the identical 43-character string (the two unused trailing bits MUST be zero).

Conversion rules:

1. **JWK (`publicKeyJwk`).** Require `kty` exactly `"OKP"`, `crv` exactly `"Ed25519"`, and `x` a
   string. The JWK MUST NOT contain private key material (`d`). Decode `x` as unpadded base64url with
   the canonical-encoding check above; `public_key_canonical = x`. Other JWK members (`kid`, `use`,
   `alg`, …) do not affect the conversion.
2. **Multibase (`publicKeyMultibase`).** Require a string starting with `z` (base58btc); no `u`,
   `f`, `m` or other multibase prefixes in this revision. Decode base58btc strictly (reject any
   character outside `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`, whitespace and
   non-canonical encodings). The decoded bytes MUST be exactly 34: the Ed25519 public-key multicodec
   prefix `0xed 0x01` followed by the 32-byte public key. Re-encode the 32-byte key as unpadded
   base64url (43 characters); that string is `public_key_canonical`.

Anything else (another curve, wrong codec prefix, wrong length, padding, non-canonical base64url,
whitespace, private material) fails closed as `did_document_invalid`.

Then, for **every** method used by `authentication`:

- find credentials in the referenced `IdentityVersionDescriptor.public_credentials` where
  `algorithm_family === "ed25519"`, `public_key_canonical` equals the converted key, and `usage`
  includes `"AUTHENTICATION"`;
- there MUST be **exactly one** such `CredentialDescriptor`. Zero matches, or more than one match, is
  `did_key_not_in_version` (the adapter detail can distinguish `no_match` from `ambiguous_match`);
- every authentication method must match; one unmatched method fails the whole binding. There is no
  partial match and no fallback to another key, curve or credential.

The mapping checks key material and declared usage only. Temporal validity (`not_before`/`not_after`),
revocation status and historical-signature rules remain UIA evaluations (`evaluateCredentialUsage`,
`evaluateHistoricalSignature`, `CredentialRevocationRecord`); this profile neither replaces them nor
treats a key match as acceptance.

## 4. Profile discovery and hash binding

The profile remains a declaration (`.github#47`/`#78`): it carries no keys, credentials, acceptance or
authority, and `profile_ref` is not a trust signal (CORE-001 §3.2.1).

### 4.1. Service entries

- The DID document MUST contain **exactly one** `service` entry with `type: "AgentFederationProfile"`.
  Its `serviceEndpoint` MUST resolve to the URL derived from the controlling domain:
  `https://<home_domain>/.well-known/agent-federation/profile.json` — scheme `https`, host and port
  equal to `home_domain`, path exactly `/.well-known/agent-federation/profile.json`, no userinfo,
  query or fragment, no redirect. Missing, duplicate, malformed or mismatched entries fail closed as
  `did_service_mismatch`.
- A service entry with `type: "AgentFederationIdentity"` is optional. If present it MUST be unique and
  point to `https://<home_domain>/.well-known/agent-federation/identity.json`; otherwise
  `did_service_mismatch`. The identity publication's location and schema are outside this profile
  (see Open Question 6); UIA records are still presented and admitted through the `.github#77` path.
- Other service types are ignored by binding logic but remain covered by `did_document_digest`.

A service mismatch is a rejection, never a warning: the service entry is part of the DID document whose
digest is pinned by the binding, and a document that does not advertise the expected profile location is
not bound under this profile.

### 4.2. Profile source and bytes

The profile source comes from the UIA descriptor, never from the DID document:

- If `IdentityVersionDescriptor.profile_ref` is present, it is the source. It is strict
  `{ media_type: "application/json", canonicalization: "RFC8785-JCS", hash: { algorithm: "sha256",
  value } }`, with 64 lowercase hex; the URL is not part of the descriptor (CORE-001 §3.2.1). The
  descriptor hashes with Projection v2.
- Otherwise, for compatibility with `.github#47`/`#77`, a single
  `urn:agent-federation:profile:sha256:<64 lowercase hex>` entry in `declared_protocols` may be used; the
  descriptor hashes with Projection v1. A descriptor carrying both `profile_ref` and the legacy URN is
  invalid under CORE-001 §3.2.1 and MUST be rejected, not resolved by precedence. More than one legacy
  URN is also invalid.
- If the descriptor has no profile source, no profile bytes are hash-bound to the version; the
  `AgentFederationProfile` service entry is still required by §4.1, but the adapter MUST NOT treat a
  fetched profile as bound to the version.

When a profile source exists:

1. Fetch the profile from the derived URL only (never from a different endpoint); transport rules
   (HTTPS, no redirects, bounded size/time, SSRF restrictions) are those of `.github#78` and local
   policy. Fetch or parse failure → `profile_unavailable`.
2. Compute SHA-256 over the RFC 8785 JCS canonicalization of the parsed JSON document.
3. The 64 lowercase hex digest MUST equal the descriptor's `profile_ref.hash.value` (or the legacy URN
   hex). A mismatch is `profile_hash_mismatch`; the profile is rejected, not used as a hint.
4. Profile hashes are lowercase hex; uppercase hex is rejected by the strict descriptor boundary, not
   normalized.

The fetched profile is a declaration. Matching its hash establishes integrity against the hash in the
immutable descriptor; it does not establish that the declaration is true, and it grants nothing.

## 5. Delegated `did:web` paths

`did:web:<park>:agents:<name>` is syntactically valid `did:web`, but the park controls DNS/TLS and the
DID document. The path alone MUST NOT establish a worker identity. A delegated path is accepted only
when **all** of the following accompany it:

1. **The worker is its own UIA participant.** The worker has its own `ParticipantRecord` (with
   `home_domain` equal to the controlling park domain), its own `IdentityVersionDescriptor` with its own
   key(s), and its own descriptor hash. The worker is not merely a path string.
2. **Park-signed delegation statement.** A statement signed by a `SIGNING` credential of the park's own
   accepted `IdentityVersionDescriptor` names at minimum:
   - the delegated DID (`did:web:<park>:agents:<name>`);
   - the park's `participant_id`, `identity_version_id` and `uia_descriptor_ref`;
   - the worker's `participant_id`, `identity_version_id` and `uia_descriptor_ref`;
   - the worker's canonical public key parameters (`algorithm_family: "ed25519"`, `public_key_canonical`).
   The signature MUST verify under the park credential with `usage` including `SIGNING` using the
   injectable `SignatureVerifier`; the signature envelope format and hosting of the statement are
   unresolved (Open Question 4). The worker key in the statement MUST equal both the worker's matched
   UIA credential and the key decoded from the worker DID document.
3. **Consistency.** The worker DID document's digest MUST match the worker's binding declaration; the
   worker's DID document `id` is the delegated DID; the `AgentFederationProfile` and optional
   `AgentFederationIdentity` endpoints use the park controlling domain's derived URLs; key mapping and
   profile hash checks (§3, §4) apply unchanged.

Missing, malformed, expired, wrongly-signed or mismatched delegation evidence fails closed as
`did_delegation_invalid`. A delegated binding does not create a UIA record or a new identity model:
UIA has no delegated-identity record in CORE-001, and the worker's own locally accepted identity remains
the identity artifact.

**Accountability.** Because the park controls the domain and every delegated document, quota, rate
limits and abuse cost for delegated workers MUST be charged to the park's `participant_id`; the park's
own acceptance state may be affected by its workers' behaviour (`.github#77` §4). Without the
delegation statement, worker identity and park accounting, a park could mint unbounded identities and
launder behaviour.

## 6. Rotation, rollback and revocation

A DID document can change at any time. This profile never updates an existing UIA identity version in
place.

### 6.1. Rotation

Rotation of a DID-bound identity MUST be a **new UIA `IdentityVersion`**:

1. The domain publishes the new DID document (new key material, and optionally updated services); its
   canonical digest is `D2`.
2. The participant publishes a new `IdentityVersionDescriptor` `V2` (new `id`, new
   `public_credentials`, same `participant_id`, `lineage` containing `CONTINUATION` to the previous
   version `V1`, updated `profile_ref` if the profile changed) and a new binding declaration with
   `uia_descriptor_ref = descriptorHash(V2)` and `did_document_digest = D2`.
3. The previous credential is revoked with a separate UIA `CredentialRevocationRecord`
   (`revoked_by_domain` = `home_domain`; `reason: "ROTATION"` for planned rotation, or `KEY_LOST`,
   `SUSPECTED_COMPROMISE`, `CONFIRMED_COMPROMISE`, `ADMINISTRATIVE` as applicable; `evidence_refs`
   as required). Revocation MUST NOT edit `V1` or its descriptor (CORE-001 §4.4.2).
4. Rotation is accepted as a transition from `V1` only with `CONTINUATION` lineage and either the old
   credential's revocation record or a verified old-key cross-signature over `V2`'s descriptor
   reference. Without that evidence, a new version is at most a new declaration and local policy MUST
   NOT treat it as a rotation; the adapter reports `did_version_mismatch` (detail
   `rotation_unproven`) for a claimed transition lacking it.

A key rotation without a UIA version bump is never honoured: the old version `V1` is pinned to `D1`;
after the document changes to `D2`, verifying `V1` returns `did_version_mismatch`. There is no in-place
update and no "latest document wins" rule. The DID document may be changed before `V2` is published:
that only creates a window in which `V1` fails closed until the new version and binding exist.

### 6.2. Rollback and replay

Ordering cannot be proven from a DID document's self-asserted fields, and version labels do not define
a universal order (`CONTENT_HASH` and `OPAQUE_TAG` have none; CORE-001 §3.2). Each verifying
domain/adapter therefore maintains a persistent **high-water mark** per DID:

```json
{
  "did": "did:web:agent.example",
  "sequence": 2,
  "accepted": [
    {
      "sequence": 1,
      "uia_descriptor_projection": "v2",
      "uia_descriptor_ref": "urn:hash:sha256:016410ded1de2588b7b7fcef0845ded12d20cc223607a96f1ccee0d9ab7470cf",
      "did_document_digest": "urn:hash:sha256:412b54ecb3cc1832879cd5e0c3118b523e8fe412d994fd48edf112d47dcda24c"
    },
    {
      "sequence": 2,
      "uia_descriptor_projection": "v2",
      "uia_descriptor_ref": "urn:hash:sha256:15298aba2a6b2702b79db9b331267ce6a091a2b2c9e7f697ac1673af873fdb4a",
      "did_document_digest": "urn:hash:sha256:6adf6ec623cb28b47d4943fdca8d5d4181120f0163d5db59fb045d17b4251613"
    }
  ],
  "superseded_did_document_digests": [
    "urn:hash:sha256:412b54ecb3cc1832879cd5e0c3118b523e8fe412d994fd48edf112d47dcda24c"
  ]
}
```

Rules:

- The sequence is assigned by the verifier when a binding is accepted; it is never supplied by the
  remote domain. The caller persists the high-water mark; whether it advances on verification or on
  local acceptance is local policy, but it MUST advance once a version is accepted and MUST survive
  restarts for replay detection to hold.
- A presented `(uia_descriptor_ref, did_document_digest)` pair matching an earlier accepted entry below
  the current sequence, or a presented `uia_descriptor_ref` already recorded as superseded, is
  `did_rollback`.
- A presented `did_document_digest` in `superseded_did_document_digests` is `did_rollback`, even if
  paired with a new descriptor; restoring an old document requires an explicit new decision, not a
  replay.
- A replayed DID document whose digest differs from the digest pinned for the presented descriptor is
  `did_version_mismatch` (the digest check precedes the rollback check); an older document replayed
  with its matching older binding is `did_rollback` once a newer state has been accepted.
- Without prior state, a verifier cannot detect a replay of an older version that it has never seen
  superseded. It can still require a new UIA version (`did_version_mismatch`) for any document change.
  High-water mark state loss degrades rollback detection to this first-contact limitation; the
  limitation MUST be stated by any deployment claiming replay protection.

### 6.3. Revocation

Credential revocation remains an independent UIA event: a `CredentialRevocationRecord` never deletes or
mutates a descriptor or version (CORE-001 §4.4.2). A revoked credential does not become a valid key
binding, and historical signatures are evaluated by the UIA credential rules (`ROTATION` preserves
historical validity where applicable; compromise reasons restrict it). The did:web binding profile does
not invent a revocation mechanism or a new revocation reason.

## 7. Adapter contract

The adapter returns a closed result. It must not partially accept a binding, fall back to another
projection, key, host, path or encoding, or turn a failure into a warning.

### 7.1. Inputs and success value (shape sketch)

All fields are untrusted; implementations validate them with the UIA validators and the strict rules of
this profile. The caller supplies already-fetched bytes/JSON and local state; the adapter itself is not
a network service contract.

```ts
interface DidWebBindingRequest {
  did: string;
  participant: unknown;             // untrusted ParticipantRecord JSON
  descriptor: unknown;              // untrusted IdentityVersionDescriptor JSON
  binding: unknown;                 // untrusted binding declaration JSON (§2.1)
  didDocument: unknown;             // parsed DID document JSON (§3)
  profileDocument?: unknown;        // fetched profile JSON when a profile source exists (§4)
  delegation?: readonly unknown[];  // park-signed statements for a delegated path (§5)
  revocations?: readonly unknown[]; // UIA CredentialRevocationRecord values, when relevant
  highWaterMark?: HighWaterMark;    // persisted local state (§6.2)
  signatureVerifier?: SignatureVerifier; // injectable; never a trust decision
}

interface DidWebBindingMatch {
  did: string;
  controlling_domain: string;
  participant_id: string;
  identity_version_id: string;
  uia_descriptor_projection: 'v1' | 'v2';
  uia_descriptor_ref: `urn:hash:sha256:${string}`;
  did_document_digest: `urn:hash:sha256:${string}`;
  matched_credentials: readonly {
    verification_method_id: string;
    credential_id: string;
  }[];
  profile?: {
    source: 'profile_ref' | 'legacy_urn';
    hash: string; // 64 lowercase hex
  };
  delegation?: {
    park_participant_id: string;
    park_identity_version_id: string;
  };
}
```

A successful match is **evidence for local policy**, not a `LocalAcceptanceRecord`, not a
`ParticipantRecord`, not a grant and not permission to execute anything.

### 7.2. Closed failure reasons

The first eight reasons are the DID-resolution set proposed for this interop adapter; the last three
cover delegated paths and profile binding defined here.

| Reason | Condition |
|---|---|
| `did_unknown` | DID is not a supported `did:web` shape (including non-`did:web`, unsupported path, malformed domain/path), no UIA participant/descriptor/binding is known for it, or retrieval returns 404/410. |
| `did_document_invalid` | DID document cannot be retrieved/parsed as required within the rules of §3, is not a JSON object, has wrong `id`/`controller`, missing/unsupported `verificationMethod`, invalid `authentication` reference, or invalid/unsupported key encoding. |
| `did_key_not_in_version` | An authentication method's canonical key and `algorithm_family` has no unique matching `AUTHENTICATION` credential in the referenced descriptor (zero or ambiguous matches). |
| `did_version_mismatch` | Binding declaration is malformed or has an unsupported version; binding does not match the descriptor/participant/domain; descriptor hash or projection differs; DID document digest differs from the digest pinned for the version; or a claimed rotation lacks the evidence required by §6.1. |
| `did_rollback` | Presented DID document or binding replays a superseded accepted state below the local high-water mark, or a superseded DID document digest is presented with a new descriptor. |
| `did_service_mismatch` | `AgentFederationProfile` service entry is missing/duplicated, or `AgentFederationProfile`/`AgentFederationIdentity` endpoint is malformed or differs from the derived URL. |
| `did_dns_failure` | Controlling-domain DNS resolution failed. |
| `did_tls_failure` | HTTPS/TLS negotiation or certificate validation failed, or HTTPS-only retrieval could not be satisfied. |
| `did_delegation_invalid` | Delegated path lacks a valid park-signed statement, the statement's park/worker/key/descriptor references do not match, or the park signature does not verify. |
| `profile_unavailable` | A profile source exists but the profile could not be fetched or parsed (transport failure, non-JSON, size limit). |
| `profile_hash_mismatch` | Parsed profile document hashes (RFC 8785 JCS SHA-256) to a different value than the descriptor's `profile_ref`/legacy URN. |

### 7.3. Check order and fail-closed rules

For deterministic fixtures, the adapter checks in this order and reports the first failure:

1. Supported DID shape, binding lookup and participant/descriptor presence → `did_unknown`.
2. Retrieval outcome and DID document JSON/structure → `did_dns_failure`, `did_tls_failure`,
   `did_document_invalid` (404/410 → `did_unknown`). Descriptor/participant structural validation is
   the UIA validator's error, not a DID reason.
3. Binding ↔ UIA consistency: participant/version/home-domain, selected projection, descriptor hash,
   DID document digest, and — when a transition from a previously accepted version is claimed — the
   rotation evidence of §6.1 → `did_version_mismatch`.
4. High-water mark replay/supersession check → `did_rollback`.
5. Service entries against derived URLs → `did_service_mismatch`.
6. Authentication key decoding and exact credential matching → `did_document_invalid` (encoding or
   unsupported type) then `did_key_not_in_version` (no unique match).
7. Delegated-path delegation evidence → `did_delegation_invalid`.
8. Profile fetch result (when a profile source exists) → `profile_unavailable`, then
   `profile_hash_mismatch`.

A call that fails any step returns `{ ok: false, error: { reason, detail? } }`; it must not return a
partial match, infer a missing field, retry on HTTP, or let local policy reinterpret a listed failure
as success. Local policy may be stricter or add checks; it MUST NOT make a binding-profile failure
acceptable while claiming conformance with this profile.

## 8. Trust boundaries — what this profile can and cannot detect

A DID document is mutable and domain-controlled. DNS and TLS are part of the resolution input, not
independent trust anchors. The following table is normative about what the binding checks do **not**
establish.

| Scenario | Detected by this profile? | UIA evidence / limitation |
|---|---|---|
| DID document key rotated without a new UIA version | Yes → `did_version_mismatch` (digest differs from pinned binding) or `did_key_not_in_version` (unpinned key check) | The old `IdentityVersionDescriptor` is immutable; the new key needs a new descriptor and binding. |
| DID document changed between fetches; peer holds old binding | Yes → `did_version_mismatch` | `did_document_digest` pins the document per version; no latest-document-wins rule. |
| Old DID document or old binding replayed after a newer version was accepted | Yes with local state → `did_rollback` | High-water mark and superseded digest set. Without prior state, an unseen old version is not distinguishable from first contact on the DID side alone. |
| Key mismatch between DID authentication method and UIA credential | Yes → `did_key_not_in_version` / `did_document_invalid` | Exact match on `algorithm_family` + `public_key_canonical` + `AUTHENTICATION` usage; pinned encodings prevent encoding tricks. |
| Missing or foreign service endpoint | Yes → `did_service_mismatch` | Expected endpoint derived from `home_domain`, never taken from the DID document. |
| Profile substituted after fetching | Yes (with trusted profile hash) → `profile_hash_mismatch` | `profile_ref`/legacy URN hash in the immutable descriptor; hashes are JCS SHA-256, no second scheme. |
| DNS or TLS compromise on **first contact** | **No** | An attacker controlling DNS/TLS can serve a forged DID document, profile, binding and even forged self-consistent UIA records. Only a descriptor hash/binding obtained through an independent trusted channel, prior accepted state, or out-of-band evidence detects substitution. DNS/TLS compromise is outside the binding's detection capability. |
| DNS or TLS compromise after a trusted descriptor hash was obtained | Partially: wrong bytes fail the digest/hash checks; an attacker replaying the exact pinned bytes is not detected at the transport layer | The binding proves consistency with the pinned hash, not that the current operator is honest or the host is uncompromised. |
| Compromised private key / stolen domain key | **No** | Cryptographic use is indistinguishable from legitimate use. UIA `CredentialRevocationRecord` (e.g. `CONFIRMED_COMPROMISE`, `compromise_effective_at` evidence) and local policy make it actionable; a DID document update alone is not revocation. |
| Domain owner rewrites DID document/profile to a new self-consistent version | Only as a new version | A new `IdentityVersionDescriptor` hash, new binding and UIA revocation of the old credential are required; local lineage/assumption and acceptance policy decide whether the rotation is believed. |
| Unbounded identities minted under a delegated path | Only if delegation evidence is missing/incorrect | Park-signed statement plus park accountability/quota (§5); a valid park signature does not prove the worker is safe or trusted. |

**What makes substitution visible.** The immutable descriptor hash (`uia_descriptor_ref`) binds the
binding to a version; `did_document_digest` pins the mutable document to that version; `profile_ref`
pins the profile; `CredentialDescriptor` pins the key/usage; `CredentialRevocationRecord` records
revocation without rewriting history; `LocalAcceptanceRecord` history records what this domain actually
accepted and when. Hashes are integrity references, not authenticity proofs: a peer must obtain the
expected descriptor hash or accepted state through a trusted channel (or prior interaction) for the
hashes to detect substitution. A DID document never carries that trust itself.

## 9. Worked examples

All hashes below are real RFC 8785 JCS + SHA-256 outputs for the literal JSON values shown; they can be
recomputed with the UIA reference implementation (`canonicalSha256`, `descriptorProjection`,
`descriptorHash`). The binding declaration is shown as the adapter input artifact; its placement remains
Open Question 1.

### 9.1. Encoding vectors (Ed25519)

Canonical form is unpadded base64url of the raw 32-byte key; `algorithm_family` is `"ed25519"`.

| Raw key (32 bytes, hex) | `public_key_canonical` | `publicKeyMultibase` (multibase `z`, base58btc of `0xed01` + key) |
|---|---|---|
| `d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a` (RFC 8037 example key) | `11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo` | `z6MktwupdmLXVVqTzCw4i46r4uGyosGXRnR3XjN4Zq7oMMsw` |
| `0000000000000000000000000000000000000000000000000000000000000000` | `AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA` | `z6MkeTG3bFFSLYVU7VqhgZxqr6YzpaGrQtFMh1uvqGy1vDnP` |
| `0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20` | `AQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHyA` | `z6MkeXCES4onVW4up9Qgz1KRnZsKmGufcaZxF6Zpv2w5QwUK` |

Both supported encodings for the same key MUST produce the same `public_key_canonical`:
`{"kty":"OKP","crv":"Ed25519","x":"11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo"}` and
`"z6MktwupdmLXVVqTzCw4i46r4uGyosGXRnR3XjN4Zq7oMMsw"` both map to
`("ed25519", "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo")`.

Rejected conversion vectors (all `did_document_invalid`): base64url with padding
(`11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo=`), non-canonical trailing bits
(`11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURp` — decodes to the same 32 bytes but does not re-encode
identically), a JWK with `crv: "X25519"` or a private `"d"` member, a multibase string with a non-`z`
prefix, whitespace, a wrong codec prefix (`0xed02`), or a 33/35-byte payload.

### 9.2. Positive direct binding

Participant (`home_domain` = controlling domain `agent.example`):

```json
{
  "id": "participant:agent.example",
  "kind": "AGENT",
  "home_domain": "agent.example",
  "registered_at": 0
}
```

Profile (hash over JCS = `643b151438f23d77623f8cbbc17933da107c1697909cab8f84ae1af79a23620a`):

```json
{
  "profile_version": "0.1.0",
  "name": "Agent at agent.example",
  "role": "worker",
  "capabilities": [
    { "id": "did-web-binding", "description": "Publishes a did:web binding for its UIA identity" }
  ],
  "interfaces": [],
  "constraints": {}
}
```

Identity version descriptor (Projection v2; `descriptorHash` =
`urn:hash:sha256:016410ded1de2588b7b7fcef0845ded12d20cc223607a96f1ccee0d9ab7470cf`):

```json
{
  "id": "idv:agent.example@1",
  "participant_id": "participant:agent.example",
  "version_label": "1.0.0",
  "version_scheme": "SEMVER_2",
  "declared_protocols": ["mcp"],
  "public_credentials": [
    {
      "credential_id": "cred:agent.example:1",
      "issuer_domain": "agent.example",
      "usage": ["AUTHENTICATION"],
      "algorithm_family": "ed25519",
      "public_key_canonical": "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo",
      "not_before": 0
    }
  ],
  "lineage": [],
  "published_at": 0,
  "profile_ref": {
    "media_type": "application/json",
    "canonicalization": "RFC8785-JCS",
    "hash": { "algorithm": "sha256", "value": "643b151438f23d77623f8cbbc17933da107c1697909cab8f84ae1af79a23620a" }
  }
}
```

DID document, fetched from `https://agent.example/.well-known/did.json` (JCS digest =
`urn:hash:sha256:412b54ecb3cc1832879cd5e0c3118b523e8fe412d994fd48edf112d47dcda24c`):

```json
{
  "@context": ["https://www.w3.org/ns/did/v1"],
  "id": "did:web:agent.example",
  "controller": "did:web:agent.example",
  "verificationMethod": [
    {
      "id": "did:web:agent.example#key-1",
      "type": "JsonWebKey2020",
      "controller": "did:web:agent.example",
      "publicKeyJwk": {
        "kty": "OKP",
        "crv": "Ed25519",
        "x": "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo"
      }
    },
    {
      "id": "did:web:agent.example#key-2",
      "type": "Ed25519VerificationKey2020",
      "controller": "did:web:agent.example",
      "publicKeyMultibase": "z6MktwupdmLXVVqTzCw4i46r4uGyosGXRnR3XjN4Zq7oMMsw"
    }
  ],
  "authentication": ["did:web:agent.example#key-1", "did:web:agent.example#key-2"],
  "service": [
    {
      "id": "did:web:agent.example#federation-profile",
      "type": "AgentFederationProfile",
      "serviceEndpoint": "https://agent.example/.well-known/agent-federation/profile.json"
    },
    {
      "id": "did:web:agent.example#federation-identity",
      "type": "AgentFederationIdentity",
      "serviceEndpoint": "https://agent.example/.well-known/agent-federation/identity.json"
    }
  ]
}
```

Binding declaration:

```json
{
  "binding_version": "0.1.0",
  "did": "did:web:agent.example",
  "home_domain": "agent.example",
  "participant_id": "participant:agent.example",
  "identity_version_id": "idv:agent.example@1",
  "uia_descriptor_ref": "urn:hash:sha256:016410ded1de2588b7b7fcef0845ded12d20cc223607a96f1ccee0d9ab7470cf",
  "uia_descriptor_projection": "v2",
  "did_document_digest": "urn:hash:sha256:412b54ecb3cc1832879cd5e0c3118b523e8fe412d994fd48edf112d47dcda24c"
}
```

Expected result: success. Both authentication methods map to
`(ed25519, 11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo)` and match the single credential
`cred:agent.example:1`; service endpoints match the derived URLs; the profile JCS hash matches
`profile_ref`. The result is a binding match only — local acceptance is a separate CORE-001 §9 act.

### 9.3. Negative cases (relative to §9.2)

For the service/key cases, the DID document digest in the binding is updated to the digest of the
modified document so the targeted check is reached; the descriptor and profile remain as in §9.2.

| Case | Change | Expected reason |
|---|---|---|
| Key mismatch | Replace both authentication keys with the all-zero key `K2` (`AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA` / `z6MkeTG3bFFSLYVU7VqhgZxqr6YzpaGrQtFMh1uvqGy1vDnP`), update `did_document_digest` to `urn:hash:sha256:c18058f011e7c85e802616e0742e673d0dd979cf4b89f70c1d4a47ec7fc38169`; credential still lists the RFC 8037 key. | `did_key_not_in_version` |
| Service endpoint mismatch | Change `AgentFederationProfile.serviceEndpoint` to `https://cdn.example/.well-known/agent-federation/profile.json`, update `did_document_digest` to `urn:hash:sha256:fa5585102c00522666b41063e3a613616c2719bd8db6945ced4ef5ebcbe8311c`. | `did_service_mismatch` |
| Missing service entry | Remove the `AgentFederationProfile` service entry, update `did_document_digest` to `urn:hash:sha256:58fa17f53b540c1c120d175a4fc2a6a16140adf33b5547c7a477086898acab62`. | `did_service_mismatch` |
| Mutable DID document / rotation without version bump | Replace the authentication key material with `K2` but keep the binding's pinned digest `412b54…` and version `idv:agent.example@1`. | `did_version_mismatch` |
| Replayed old document/binding (rollback) | High-water mark has accepted sequence 2 = descriptor `urn:hash:sha256:15298aba2a6b2702b79db9b331267ce6a091a2b2c9e7f697ac1673af873fdb4a` with DID digest `urn:hash:sha256:6adf6ec623cb28b47d4943fdca8d5d4181120f0163d5db59fb045d17b4251613`; present the §9.2 binding (`016410…` / `412b54…`) again. | `did_rollback` |
| Unknown DID | `did:web:unregistered.example` with no participant, descriptor or binding. | `did_unknown` |
| DNS failure | TLS/HTTPS resolution of `agent.example` fails at the resolver. | `did_dns_failure` |
| TLS failure | Certificate validation fails, or HTTPS is not available. | `did_tls_failure` |
| Profile substitution | Fetch the §9.2 profile with `role` changed to `"orchestrator"` (JCS SHA-256 `bbf970e8a09ad69d61e5a85c4e065d4974957ff9dab8748d2c7c2e0050237d0c`); descriptor still pins `643b15…`. | `profile_hash_mismatch` |
| Missing authentication | Remove `authentication` or leave it empty. | `did_document_invalid` |
| Delegated path without delegation statement | `did:web:park.example:agents:alice` with matching DID document and worker records but no park-signed statement. | `did_delegation_invalid` |

A valid rotation uses the same pattern as §9.2 with: descriptor `idv:agent.example@2`, credential
`cred:agent.example:2` with `K2`, `lineage: [{ "parent_version_id": "idv:agent.example@1", "relation":
"CONTINUATION" }]`, descriptor hash
`urn:hash:sha256:15298aba2a6b2702b79db9b331267ce6a091a2b2c9e7f697ac1673af873fdb4a`, DID document with
`K2` and digest `urn:hash:sha256:6adf6ec623cb28b47d4943fdca8d5d4181120f0163d5db59fb045d17b4251613`,
and a `ROTATION` revocation record for `cred:agent.example:1`. Dropping the `CONTINUATION` link or the
revocation/cross-signature makes the claimed rotation `did_version_mismatch` (`rotation_unproven`).

### 9.4. Delegated path example

Park and worker are separate participants; the worker's `home_domain` is the park controlling domain
`park.example`. Worker descriptor (Projection v2, hash
`urn:hash:sha256:bfbd26735cb192941d57cffc1b168947c8f835f719dfe46335123f05840f0701`) uses key `K2`:

```json
{
  "id": "idv:park.example:alice@1",
  "participant_id": "participant:park.example:alice",
  "version_label": "1.0.0",
  "version_scheme": "SEMVER_2",
  "declared_protocols": ["mcp"],
  "public_credentials": [
    {
      "credential_id": "cred:park.example:alice:1",
      "issuer_domain": "park.example",
      "usage": ["AUTHENTICATION"],
      "algorithm_family": "ed25519",
      "public_key_canonical": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      "not_before": 0
    }
  ],
  "lineage": [],
  "published_at": 0,
  "profile_ref": {
    "media_type": "application/json",
    "canonicalization": "RFC8785-JCS",
    "hash": { "algorithm": "sha256", "value": "643b151438f23d77623f8cbbc17933da107c1697909cab8f84ae1af79a23620a" }
  }
}
```

Worker DID document, fetched from `https://park.example/agents/alice/did.json` (JCS digest
`urn:hash:sha256:b080b7a1245ee2cdc753ade1410b2e7891e9d9681e6e040aa5e19d5df849d960`):

```json
{
  "@context": ["https://www.w3.org/ns/did/v1"],
  "id": "did:web:park.example:agents:alice",
  "controller": "did:web:park.example:agents:alice",
  "verificationMethod": [
    {
      "id": "did:web:park.example:agents:alice#key-1",
      "type": "JsonWebKey2020",
      "controller": "did:web:park.example:agents:alice",
      "publicKeyJwk": {
        "kty": "OKP",
        "crv": "Ed25519",
        "x": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
      }
    }
  ],
  "authentication": ["did:web:park.example:agents:alice#key-1"],
  "service": [
    {
      "id": "did:web:park.example:agents:alice#federation-profile",
      "type": "AgentFederationProfile",
      "serviceEndpoint": "https://park.example/.well-known/agent-federation/profile.json"
    },
    {
      "id": "did:web:park.example:agents:alice#federation-identity",
      "type": "AgentFederationIdentity",
      "serviceEndpoint": "https://park.example/.well-known/agent-federation/identity.json"
    }
  ]
}
```

Park descriptor (Projection v2, hash
`urn:hash:sha256:acf6f6507a8270da10f170686bf3ef6c3b353e8a34303db885654429c2027d64`) has participant
`participant:park.example`, version `idv:park.example@1`, and a `SIGNING` credential
`cred:park.example:1` with the `K3` key
(`AQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHyA`):

```json
{
  "id": "idv:park.example@1",
  "participant_id": "participant:park.example",
  "version_label": "1.0.0",
  "version_scheme": "SEMVER_2",
  "declared_protocols": ["mcp"],
  "public_credentials": [
    {
      "credential_id": "cred:park.example:1",
      "issuer_domain": "park.example",
      "usage": ["SIGNING"],
      "algorithm_family": "ed25519",
      "public_key_canonical": "AQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHyA",
      "not_before": 0
    }
  ],
  "lineage": [],
  "published_at": 0,
  "profile_ref": {
    "media_type": "application/json",
    "canonicalization": "RFC8785-JCS",
    "hash": { "algorithm": "sha256", "value": "643b151438f23d77623f8cbbc17933da107c1697909cab8f84ae1af79a23620a" }
  }
}
```

The worker's `ParticipantRecord` is
`{ "id": "participant:park.example:alice", "kind": "AGENT", "home_domain": "park.example",
"registered_at": 0 }`. A valid delegation statement (its park signature verified with the injectable
`SignatureVerifier`; envelope unspecified — Open Question 4):

```json
{
  "delegation_version": "0.1.0",
  "did": "did:web:park.example:agents:alice",
  "park": {
    "participant_id": "participant:park.example",
    "identity_version_id": "idv:park.example@1",
    "uia_descriptor_ref": "urn:hash:sha256:acf6f6507a8270da10f170686bf3ef6c3b353e8a34303db885654429c2027d64"
  },
  "worker": {
    "participant_id": "participant:park.example:alice",
    "identity_version_id": "idv:park.example:alice@1",
    "uia_descriptor_ref": "urn:hash:sha256:bfbd26735cb192941d57cffc1b168947c8f835f719dfe46335123f05840f0701"
  },
  "worker_key": {
    "algorithm_family": "ed25519",
    "public_key_canonical": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
  },
  "issued_at": 0
}
```

With this statement verified, the worker binding, key mapping and profile hash match; quota and abuse
accounting are charged to `participant:park.example`.

## 10. Open Questions

These decisions are deliberately not invented as normative rules here; the current fail-closed
behaviour is stated so implementations do not guess.

1. **Where does the binding declaration live?** Participant profile extension, a separate well-known
   binding document, or a future `IdentityVersionDescriptor` extension (the issue proposal suggests
   keeping it out of the profile and out of CORE-001 until the use case is proven). This profile treats
   it as an adapter input artifact. A related choice is what authenticates it (TLS from `home_domain`,
   a signature by a `SIGNING` credential, or both).
2. **First-seen DID onboarding.** Should an unknown `did:web` produce a proposed `ParticipantRecord`, or
   must the participant publish UIA records first? This revision does neither automatically:
   `did_unknown` is returned and onboarding goes through `.github#77`.
3. **Ownership of the adapter.** Does the binding profile implementation belong in UIA, the gateway, or
   a separate library? This repository contains the specification only and implements no resolver.
4. **Delegation statement format and signature envelope.** The minimum fields and verification
   conditions are specified in §5; the serialization of the park signature (and whether the statement
   becomes a UIA record or stays an adapter artifact) is not defined by CORE-001. `SignatureVerifier`
   is the injectable interface.
5. **Multi-tenant profile discovery.** Participants homed under the same park domain share the fixed
   `/.well-known/agent-federation/profile.json` URL (CORE-001 §3.2.1, `.github#78`). How per-worker
   profiles are bound without changing that path rule is unresolved.
6. **`AgentFederationIdentity` publication.** The service entry and identity URL are treated as an
   optional consistency-checked hint; the identity publication schema/location is not defined by
   CORE-001 or this profile.
7. **High-water mark scope and custody.** Per-DID, per-participant, or per-verifier, retention period,
   shared storage across replicas, and behavior after state loss are local design choices. The profile
   requires the monotonic state for rollback detection and states the limitation when it is absent.
8. **Is a profile source required for a DID binding?** UIA makes `profile_ref` optional; this profile
   requires the discovery service entry and verifies profile bytes only when a source exists. Whether
   every DID-bound version should require a profile source remains open.

Future revisions may add algorithm families beyond Ed25519, multibase prefixes beyond `z`, and other
`did:web` path shapes; none are accepted in `0.1.0`.

## 11. Conformance notes

A future resolver implementation claiming `did:web` binding profile `0.1.0` must at least reproduce:

- the encoding vectors and rejections of §9.1 (JWK/multibase → canonical; no silent conversion);
- the positive direct fixture of §9.2 (including exact JCS digests, Projection v2 selection and profile
  hash);
- every negative case of §9.3 with the stated reason, including fail-closed service, key, mutation and
  rollback behaviour;
- the delegated positive and negative cases of §9.4/§9.3 and the park accountability rule;
- the trust-boundary statement of §8: DNS/TLS compromise on first contact is not detected by the
  binding and MUST NOT be claimed as detected.

This repository adds no code, schema or resolver for this profile. The documented examples are
normative vectors for that future implementation and for review of this profile.

## 12. References

- `UIA-CORE-001 Rev 0.4.0`: §3.1 `ParticipantRecord`; §3.2/§3.2.1 `IdentityVersionDescriptor` and
  `profile_ref`; §4.2–§4.4 `CredentialDescriptor` and revocation; §5 lineage; §7.1–§7.3 descriptor
  hashing and projections; §9 `LocalAcceptanceRecord`.
- `agent-federation/.github#47` — Participant Profile semantics (`profile` is a declaration, not identity).
- `agent-federation/.github#77` — zero-step onboarding; profile hash reference, local acceptance and
  park/worker accountability.
- `agent-federation/.github#78` — Participant Profile v0 schema, JCS/SHA-256 hash and retrieval rules.
- `agent-federation/uia#95` — `profile_ref` extension and Projection v2.
- `agent-federation/uia#96` — this `did:web` interop adapter issue.
- [`THREAT-MODEL.md`](./THREAT-MODEL.md) T-20 — DNS/TLS compromise, document substitution and replay.
