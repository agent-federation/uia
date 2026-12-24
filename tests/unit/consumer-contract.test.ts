/**
 * Consumer-contract regression (uia#93, following #92).
 *
 * A consumer checks this repository out at a pinned SHA as a dependency and
 * runs its suite from a directory that contains the checkout. The consumer
 * imports only the surface it uses (`src/index.ts`); UIA's own suite stays
 * UIA's gate. These tests pin the checkout behavior that keeps a consumer's
 * run clean: dependency test files under `node_modules` are not collected, the
 * #92 `.gitignore` glob is present, and `src/` builds without an install.
 *
 * A full cross-repository harness running the gateway's suite from here is out
 * of scope; this is the closest local regression.
 */
import { expect, test } from 'bun:test';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));

function temporaryDirectory(prefix: string): string {
  return mkdtempSync(path.join(tmpdir(), prefix));
}

function run(command: string[], cwd: string) {
  const result = Bun.spawnSync({
    cmd: command,
    cwd,
    stdout: 'pipe',
    stderr: 'pipe',
    env: { ...process.env, NODE_PATH: '' },
  });
  return {
    exitCode: result.exitCode,
    output: `${result.stdout.toString()}${result.stderr.toString()}`,
  };
}

test('a consumer from a pinned checkout does not collect dependency test files', () => {
  const root = temporaryDirectory('uia-consumer-contract-');
  try {
    const checkout = path.join(root, 'uia');
    mkdirSync(checkout, { recursive: true });
    cpSync(path.join(REPO_ROOT, 'src'), path.join(checkout, 'src'), { recursive: true });
    cpSync(path.join(REPO_ROOT, 'package.json'), path.join(checkout, 'package.json'));
    cpSync(path.join(REPO_ROOT, '.gitignore'), path.join(checkout, '.gitignore'));

    // A dependency spec that would fail the consumer's run if it were collected.
    const dependencySpec = path.join(checkout, 'node_modules', 'yaml', 'spec', 'yaml.test.ts');
    mkdirSync(path.dirname(dependencySpec), { recursive: true });
    writeFileSync(
      dependencySpec,
      [
        "import { expect, test } from 'bun:test';",
        "test('DEPENDENCY_SPEC_MUST_NOT_RUN', () => { expect(true).toBe(false); });",
        '',
      ].join('\n'),
    );

    writeFileSync(
      path.join(root, 'consumer.test.ts'),
      [
        "import { expect, test } from 'bun:test';",
        "import { UIA_CORE_001_REVISION } from './uia/src/index.ts';",
        "test('consumer imports only the UIA surface it uses', () => {",
        "  expect(typeof UIA_CORE_001_REVISION).toBe('string');",
        '  expect(UIA_CORE_001_REVISION.length).toBeGreaterThan(0);',
        '});',
        '',
      ].join('\n'),
    );

    expect(existsSync(path.join(root, 'node_modules'))).toBe(false);
    const result = run([process.execPath, 'test'], root);

    expect(result.output).toContain('consumer imports only the UIA surface it uses');
    expect(result.output).not.toContain('DEPENDENCY_SPEC_MUST_NOT_RUN');
    expect(result.output).toContain('1 pass');
    expect(result.exitCode).toBe(0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('#92 checkout rules stay documented in gitignore and tsconfig.build.json', () => {
  const gitignore = readFileSync(path.join(REPO_ROOT, '.gitignore'), 'utf8')
    .split('\n')
    .map((line) => line.trim());
  expect(gitignore).toContain('**/node_modules/**/*.test.ts');

  const buildConfig = readFileSync(path.join(REPO_ROOT, 'tsconfig.build.json'), 'utf8');
  expect(buildConfig).toMatch(/"types":\s*\[\s*\]/);
  expect(buildConfig).toContain('"include": ["src/**/*.ts"]');
});

test('the exported library builds without an install', () => {
  const root = temporaryDirectory('uia-consumer-build-');
  try {
    cpSync(path.join(REPO_ROOT, 'src'), path.join(root, 'src'), { recursive: true });
    cpSync(path.join(REPO_ROOT, 'package.json'), path.join(root, 'package.json'));
    cpSync(path.join(REPO_ROOT, 'tsconfig.json'), path.join(root, 'tsconfig.json'));
    cpSync(path.join(REPO_ROOT, 'tsconfig.build.json'), path.join(root, 'tsconfig.build.json'));

    const tsc = path.join(REPO_ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
    expect(existsSync(tsc)).toBe(true);
    expect(existsSync(path.join(root, 'node_modules'))).toBe(false);

    const result = run([process.execPath, tsc, '-p', path.join(root, 'tsconfig.build.json')], root);

    expect(result.output).toBe('');
    expect(result.exitCode).toBe(0);
    expect(existsSync(path.join(root, 'build', 'index.js'))).toBe(true);
    expect(existsSync(path.join(root, 'build', 'index.d.ts'))).toBe(true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 15_000);
