// Proposal-only known-answer test for Projection v2 (agent-federation/uia#95).
//
// The fixture pins a full IdentityVersionDescriptor with profile_ref, its v2
// canonical bytes and SHA-256, and the v1 SHA-256 of the same descriptor with
// the field removed. Nothing here is normative until #95 is decided; the test
// exists so the projection split stays checkable and cannot silently drift.

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { canonicalize, canonicalSha256 } from '../../src/core/canonical.js';
import { validateIdentityVersionDescriptor } from '../../src/core/entities.js';
import { descriptorHashInput } from '../../src/core/hashing.js';
import type { JsonValue } from '../../src/core/primitives.js';

const DIR = path.join(import.meta.dir, 'fixtures', 'projection-v2');
const descriptor = JSON.parse(readFileSync(path.join(DIR, 'descriptor.json'), 'utf8')) as {
  readonly profile_ref?: JsonValue;
} & Record<string, JsonValue>;
const expected = JSON.parse(readFileSync(path.join(DIR, 'expected.json'), 'utf8')) as {
  readonly projection: string;
  readonly canonical: string;
  readonly sha256: string;
  readonly v1_sha256: string;
};

function v1Projection(): JsonValue {
  const withoutProfile: Record<string, JsonValue> = { ...descriptor };
  delete withoutProfile.profile_ref;
  return descriptorHashInput(withoutProfile as never);
}

function v2Projection(): JsonValue {
  return { ...(v1Projection() as Record<string, JsonValue>), profile_ref: descriptor.profile_ref } as JsonValue;
}

function confirms(projection: 'v1' | 'v2', digest: string): boolean {
  return canonicalSha256(projection === 'v2' ? v2Projection() : v1Projection()) === digest;
}

describe('Projection v2 proposal fixture', () => {
  test('is a valid descriptor without profile_ref and rejects the field at the v1 boundary', () => {
    expect(() => v1Projection()).not.toThrow();
    expect(validateIdentityVersionDescriptor(descriptor as never).ok).toBe(false);
  });

  test('matches the pinned v2 canonical bytes and SHA-256', () => {
    expect(expected.projection).toBe('v2');
    expect(canonicalize(v2Projection())).toBe(expected.canonical);
    expect(canonicalSha256(v2Projection())).toBe(expected.sha256);
  });

  test('the v1 digest of the same descriptor differs and is pinned', () => {
    expect(canonicalSha256(v1Projection())).toBe(expected.v1_sha256);
    expect(expected.v1_sha256).not.toBe(expected.sha256);
  });

  test('a digest from one projection never confirms the other', () => {
    expect(confirms('v2', expected.sha256)).toBe(true);
    expect(confirms('v1', expected.v1_sha256)).toBe(true);
    expect(confirms('v2', expected.v1_sha256)).toBe(false);
    expect(confirms('v1', expected.sha256)).toBe(false);
  });
});
