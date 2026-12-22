// Descriptor hashing with the explicit §7.1/§7.3 projections (Rev 0.4.0).
//
// The projection is deliberately field-by-field: the hash covers exactly the
// normative fields and never the whole descriptor object, so transport
// envelopes, signatures, ledger metadata, assessments, revocations and
// acceptance records cannot influence it.
//
// Nested records (credentials, lineage links, profile reference) are projected
// through their own declared field lists for the same reason: an unknown nested
// property must not silently become part of the hash. Unknown properties are
// rejected earlier, at the descriptor validation boundary (see entities.ts).
//
// Descriptors without `profile_ref` hash with Projection v1 (eight fields).
// Descriptors with `profile_ref` hash with Projection v2 (v1 plus `profile_ref`).
// There is no fallback between projections.

import { canonicalSha256 } from './canonical.js';
import type { CredentialDescriptor, IdentityVersionDescriptor, LineageLink, ProfileReference } from './entities.js';
import { validateIdentityVersionDescriptor } from './entities.js';
import { CanonicalizationError } from './errors.js';
import type { DeepReadonly } from './ownership.js';
import type { JsonValue } from './primitives.js';

type JsonObject = { [key: string]: JsonValue };

/** The descriptor projection selected by the descriptor's shape (§7.3). */
export type DescriptorProjectionVersion = 'v1' | 'v2';

/** Selected projection version together with its hash input and digest. */
export interface DescriptorProjection {
  readonly version: DescriptorProjectionVersion;
  readonly input: JsonValue;
  readonly hash: `urn:hash:sha256:${string}`;
}

function projectCredential(credential: DeepReadonly<CredentialDescriptor>): JsonObject {
  const projected: JsonObject = {
    credential_id: credential.credential_id,
    issuer_domain: credential.issuer_domain,
    usage: credential.usage,
    algorithm_family: credential.algorithm_family,
    public_key_canonical: credential.public_key_canonical,
    not_before: credential.not_before,
  };
  if (credential.not_after !== undefined) {
    projected.not_after = credential.not_after;
  }
  if (credential.revocation_endpoint_ref !== undefined) {
    projected.revocation_endpoint_ref = credential.revocation_endpoint_ref;
  }
  return projected;
}

function projectLineageLink(link: DeepReadonly<LineageLink>): JsonObject {
  const projected: JsonObject = {
    parent_version_id: link.parent_version_id,
    relation: link.relation,
  };
  if (link.declared_rationale !== undefined) {
    projected.declared_rationale = link.declared_rationale;
  }
  if (link.continuity_proof_ref !== undefined) {
    projected.continuity_proof_ref = link.continuity_proof_ref;
  }
  return projected;
}

function projectProfileReference(profileRef: DeepReadonly<ProfileReference>): JsonObject {
  return {
    media_type: profileRef.media_type,
    canonicalization: profileRef.canonicalization,
    hash: {
      algorithm: profileRef.hash.algorithm,
      value: profileRef.hash.value,
    },
  };
}

function hashProjectionInput(input: JsonValue): `urn:hash:sha256:${string}` {
  return `urn:hash:sha256:${canonicalSha256(input)}`;
}

function projectDescriptor(descriptor: DeepReadonly<IdentityVersionDescriptor>): {
  readonly version: DescriptorProjectionVersion;
  readonly input: JsonObject;
} {
  const validated = validateIdentityVersionDescriptor(descriptor);
  if (!validated.ok) {
    throw new CanonicalizationError(validated.error.message);
  }
  const source = validated.value;

  const v1: JsonObject = {
    id: source.id,
    participant_id: source.participant_id,
    version_label: source.version_label,
    version_scheme: source.version_scheme,
    declared_protocols: source.declared_protocols,
    public_credentials: source.public_credentials.map(projectCredential),
    lineage: source.lineage.map(projectLineageLink),
    published_at: source.published_at,
  };

  if (source.profile_ref === undefined) {
    return { version: 'v1', input: v1 };
  }

  return {
    version: 'v2',
    input: {
      ...v1,
      profile_ref: projectProfileReference(source.profile_ref),
    },
  };
}

/**
 * Selects the projection version for `descriptor` and returns its hash input
 * and digest. Projection v1 is selected when `profile_ref` is absent and
 * Projection v2 when it is present (§7.3); `version` lets callers bind a
 * `DESCRIPTOR_HASH_CONFIRMED` check to the same projection that produced the
 * digest.
 *
 * Re-validates the descriptor first and throws `CanonicalizationError` if it is
 * not a valid descriptor, rather than silently omitting fields or hashing a
 * subset of a wrapper object.
 */
export function descriptorProjection(descriptor: DeepReadonly<IdentityVersionDescriptor>): DescriptorProjection {
  const { version, input } = projectDescriptor(descriptor);
  return {
    version,
    input,
    hash: hashProjectionInput(input),
  };
}

/**
 * Builds the selected hash input: Projection v1 (exactly `id`,
 * `participant_id`, `version_label`, `version_scheme`, `declared_protocols`,
 * `public_credentials`, `lineage`, `published_at`) when `profile_ref` is absent,
 * or Projection v2 (v1 plus `profile_ref`) when it is present.
 */
export function descriptorHashInput(descriptor: DeepReadonly<IdentityVersionDescriptor>): JsonValue {
  return projectDescriptor(descriptor).input;
}

/**
 * Returns `urn:hash:sha256:<64 lowercase hex>` for the selected §7.1
 * projection. Projection v1 digests are byte-identical to the previous
 * revision for descriptors without `profile_ref`.
 */
export function descriptorHash(descriptor: DeepReadonly<IdentityVersionDescriptor>): `urn:hash:sha256:${string}` {
  const { input } = projectDescriptor(descriptor);
  return hashProjectionInput(input);
}
