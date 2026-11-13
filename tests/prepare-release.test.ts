/*
 * Copyright Elastic Technologies Inc. and/or licensed to Elastic Technologies Inc. under one
 * or more contributor license agreements. See the NOTICE file distributed with
 * this work for additional information regarding copyright
 * ownership. Elastic Technologies Inc. licenses this file to you under
 * the Apache License, Version 2.0 (the "License"); you may
 * not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from '@jest/globals';
import {
  isLogicalBump,
  prepareRelease,
  releaseNotes,
  stampChangelog,
  unreleasedEntries,
} from '../scripts/prepare-release.ts';
import { validateRepo } from '../scripts/plugin-lib.ts';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

const CHANGELOG = `# Changelog

## [Unreleased]

### Added

- feat: add widget (#3)
  - Skills added: \`kibana/widget\`
- fix: tidy (#4)

## [0.1.0] - 2026-01-01

- Old entry (#1)
`;

describe('isLogicalBump', () => {
  it.each([
    ['0.0.0', '0.1.0', true],
    ['0.1.0', '0.1.1', true],
    ['0.1.1', '0.2.0', true],
    ['0.2.0', '1.0.0', true],
    ['0.1.0', '0.1.0', false],
    ['0.1.0', '0.3.0', false],
    ['0.1.1', '0.2.1', false],
    ['0.1.0', '1.0.1', false],
    ['0.1.0', 'v0.2.0', false],
  ])('%s -> %s is %s', (from, to, ok) => {
    expect(isLogicalBump(from, to)).toBe(ok);
  });
});

describe('changelog helpers', () => {
  it('reads only top-level [Unreleased] bullets', () => {
    expect(unreleasedEntries(CHANGELOG)).toEqual([
      'feat: add widget (#3)',
      'fix: tidy (#4)',
    ]);
  });

  it('handles [Unreleased] as the last section', () => {
    expect(unreleasedEntries('## [Unreleased]\n\n- only (#9)\n')).toEqual([
      'only (#9)',
    ]);
  });

  it('builds release notes, with a fallback and a length cap', () => {
    expect(releaseNotes('0.2.0', ['a', 'b'])).toBe('Version 0.2.0.\n- a\n- b');
    expect(releaseNotes('0.2.0', [])).toBe(
      'Version 0.2.0.\n- Maintenance release.',
    );
    expect(releaseNotes('0.2.0', ['x'.repeat(5000)])).toHaveLength(4000);
  });

  it('stamps the version below [Unreleased]', () => {
    const out = stampChangelog(CHANGELOG, '0.2.0', '2026-02-02');
    expect(out).toContain(
      '## [Unreleased]\n\n## [0.2.0] - 2026-02-02\n\n### Added\n\n- feat: add widget (#3)',
    );
    expect(() => stampChangelog('# Changelog\n', '0.2.0', 'd')).toThrow(
      /no "## \[Unreleased\]"/,
    );
  });
});

describe('prepareRelease', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  function repoCopy(): string {
    const root = mkdtempSync(join(tmpdir(), 'codex-plugin-release-'));
    dirs.push(root);
    for (const p of ['.agents', 'plugins', 'CHANGELOG.md']) {
      cpSync(join(repoRoot, p), join(root, p), { recursive: true });
    }
    return root;
  }

  it('bumps version, marketplace ref, release notes and changelog together, and stays valid', () => {
    const root = repoCopy();
    const current = JSON.parse(
      readFileSync(join(root, 'plugins/elastic/plugin.json'), 'utf-8'),
    ).version as string;
    const [M, m] = current.split('.').map(Number);
    const next = `${M}.${m + 1}.0`;

    expect(prepareRelease(root, next, '2026-12-01')).toEqual({
      from: current,
      to: next,
    });

    const manifest = JSON.parse(
      readFileSync(join(root, 'plugins/elastic/plugin.json'), 'utf-8'),
    );
    const marketplace = JSON.parse(
      readFileSync(join(root, '.agents/plugins/marketplace.json'), 'utf-8'),
    );
    expect(manifest.version).toBe(next);
    expect(marketplace.plugins[0].source.ref).toBe(`v${next}`);
    expect(manifest.extensions['com.openai'].publication.release_notes).toMatch(
      new RegExp(`^Version ${next.replace(/\./g, '\\.')}\\.\\n- `),
    );
    expect(readFileSync(join(root, 'CHANGELOG.md'), 'utf-8')).toContain(
      `## [Unreleased]\n\n## [${next}] - 2026-12-01`,
    );
    expect(validateRepo(root)).toEqual([]);
  });

  it('rejects a non-logical bump and leaves files untouched', () => {
    const root = repoCopy();
    const before = readFileSync(join(root, 'plugins/elastic/plugin.json'));
    expect(() => prepareRelease(root, '9.9.9', '2026-12-01')).toThrow(
      /not a single patch, minor or major bump/,
    );
    expect(
      readFileSync(join(root, 'plugins/elastic/plugin.json')).equals(before),
    ).toBe(true);
  });
});
