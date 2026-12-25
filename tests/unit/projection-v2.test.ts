// Known-answer test for Projection v2 (§7.3, UIA-CORE-001 Rev 0.4.0).
//
// The fixture pins a full IdentityVersionDescriptor with profile_ref, its v2
// canonical bytes and SHA-256, and the v1 SHA-256 of the same descriptor with
// the field removed. The test keeps the projection split checkable: the
// library selects the projection from the descriptor, exposes the selected
// version, and a digest from one projection must not confirm the other.

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { canonicalize, canonicalSha256 } from '../../src/core/canonical.js';
import { validateIdentityVersionDescriptor, validateIdentityVersionDescriptorV1 } from '../../src/core/entities.js';
import type { IdentityVersionDescriptor } from '../../src/core/entities.js';
import { CanonicalizationError } from '../../src/core/errors.js';
import { descriptorHash, descriptorHashInput, descriptorProjection } from '../../src/core/hashing.js';
import type { DescriptorProjectionVersion } from '../../src/core/hashing.js';
import type { DeepReadonly } from '../../src/core/ownership.js';
import type { JsonValue } from '../../src/core/primitives.js';

const DIR = path.join(import.meta.dir, 'fixtures', 'projection-v2');
const fixture = JSON.parse(readFileSync(path.join(DIR, 'descriptor.json'), 'utf8')) as Record<string, JsonValue> & {
  readonly profile_ref: Record<string, JsonValue>;
};
const expected = JSON.parse(readFileSync(path.join(DIR, 'expected.json'), 'utf8')) as {
  readonly projection: string;
  readonly canonical: string;
  readonly sha256: string;
  readonly v1_sha256: string;
};

function validated(value: unknown): DeepReadonly<IdentityVersionDescriptor> {
  const result = validateIdentityVersionDescriptor(value);
  if (!result.ok) {
    throw new Error(`fixture must be valid: ${result.error.message}`);
  }
  return result.value;
}

function withoutProfileRef(): Record<string, JsonValue> {
  const withoutProfile: Record<string, JsonValue> = { ...fixture };
  delete withoutProfile.profile_ref;
  return withoutProfile;
}

function confirms(
  descriptor: DeepReadonly<IdentityVersionDescriptor>,
  assertedVersion: DescriptorProjectionVersion,
  assertedDigest: string,
): boolean {
  const projection = descriptorProjection(descriptor);
  return projection.version === assertedVersion && projection.hash === assertedDigest;
}

describe('Projection v2 known-answer fixture (§7.3)', () => {
  test('is a valid Rev 0.4.0 descriptor with profile_ref', () => {
    const descriptor = validated(fixture);

    expect(descriptor.profile_ref as unknown).toEqual(fixture.profile_ref);
    expect(Object.isFrozen(descriptor.profile_ref)).toBe(true);
    expect(expected.projection).toBe('v2');
  });

  test('the v1-only validation path rejects the v2 descriptor', () => {
    expect(validateIdentityVersionDescriptorV1(fixture).ok).toBe(false);
    expect(validateIdentityVersionDescriptorV1(withoutProfileRef()).ok).toBe(true);
  });

  test('matches the pinned v2 canonical bytes and SHA-256', () => {
    const descriptor = validated(fixture);
    const projection = descriptorProjection(descriptor);

    expect(projection.version).toBe('v2');
    expect(canonicalize(projection.input)).toBe(expected.canonical);
    expect(canonicalSha256(projection.input)).toBe(expected.sha256);
    expect(projection.hash).toBe(`urn:hash:sha256:${expected.sha256}`);
    expect(descriptorHashInput(descriptor)).toEqual(projection.input);
    expect(descriptorHash(descriptor)).toBe(projection.hash);
  });

  test('the same descriptor without profile_ref stays on Projection v1 with its pinned digest', () => {
    const descriptor = validated(withoutProfileRef());
    const projection = descriptorProjection(descriptor);

    expect(projection.version).toBe('v1');
    expect(descriptorHashInput(descriptor)).toEqual(projection.input);
    expect(descriptorHash(descriptor)).toBe(projection.hash);
    expect(projection.input).not.toHaveProperty('profile_ref');
    expect(canonicalSha256(projection.input)).toBe(expected.v1_sha256);
    expect(projection.hash).toBe(`urn:hash:sha256:${expected.v1_sha256}`);
    expect(projection.hash).not.toBe(`urn:hash:sha256:${expected.sha256}`);
  });

  test('a v1 digest presented for a v2 descriptor is rejected', () => {
    const v2 = validated(fixture);
    const v1 = validated(withoutProfileRef());
    const v1Digest = `urn:hash:sha256:${expected.v1_sha256}`;
    const v2Digest = `urn:hash:sha256:${expected.sha256}`;

    expect(confirms(v2, 'v1', v1Digest)).toBe(false);
    expect(confirms(v1, 'v2', v2Digest)).toBe(false);
    expect(confirms(v2, 'v2', v1Digest)).toBe(false);
    expect(confirms(v2, 'v2', v2Digest)).toBe(true);
    expect(confirms(v1, 'v1', v1Digest)).toBe(true);
  });

  test('the dropped uri field is rejected by strict validation and hashing', () => {
    const withUri = {
      ...fixture,
      profile_ref: {
        ...fixture.profile_ref,
        uri: 'https://proposal.example/.well-known/agent-federation/profile.json',
      },
    };

    expect(validateIdentityVersionDescriptor(withUri).ok).toBe(false);
    expect(() => descriptorHash(withUri as unknown as DeepReadonly<IdentityVersionDescriptor>)).toThrow(
      CanonicalizationError,
    );
  });
});
