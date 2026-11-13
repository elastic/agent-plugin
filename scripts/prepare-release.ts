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

/**
 * Apply every file change a release needs, in one place:
 *  - plugins/elastic/plugin.json  version
 *  - plugins/elastic/plugin.json  extensions.com.openai.publication.release_notes
 *    (from the CHANGELOG [Unreleased] entries; OpenAI imports it on upload)
 *  - .agents/plugins/marketplace.json  source.ref -> v<version>
 *  - CHANGELOG.md  insert "## [<version>] - <date>" below "## [Unreleased]"
 *
 * Usage: node scripts/prepare-release.ts <version> [--date YYYY-MM-DD]
 * Used by .github/workflows/release.yml.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MARKETPLACE_MANIFEST,
  PLUGIN_DIR,
  PLUGIN_MANIFEST,
  readJson,
  type Marketplace,
  type PluginManifest,
} from './plugin-lib.ts';

const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const RELEASE_NOTES_MAX = 4000;

/** True when `next` is exactly one patch, minor or major bump of `current`. */
export function isLogicalBump(current: string, next: string): boolean {
  const c = VERSION_RE.exec(current);
  const n = VERSION_RE.exec(next);
  if (!c || !n) return false;
  const [cM, cm, cp] = c.slice(1).map(Number);
  const [nM, nm, np] = n.slice(1).map(Number);
  return (
    (nM === cM + 1 && nm === 0 && np === 0) ||
    (nM === cM && nm === cm + 1 && np === 0) ||
    (nM === cM && nm === cm && np === cp + 1)
  );
}

/** Bullet entries in the CHANGELOG `[Unreleased]` section, without "- ". */
export function unreleasedEntries(changelog: string): string[] {
  const m = /^## \[Unreleased\][^\n]*\n([\s\S]*?)(?=^## \[|(?![\s\S]))/m.exec(
    changelog,
  );
  if (!m) return [];
  return m[1]
    .split('\n')
    .filter((l) => /^- /.test(l))
    .map((l) => l.slice(2).trim());
}

/** Release notes text for OpenAI's `publication.release_notes`. */
export function releaseNotes(version: string, entries: string[]): string {
  const body =
    entries.length > 0
      ? entries.map((e) => `- ${e}`).join('\n')
      : '- Maintenance release.';
  const text = `Version ${version}.\n${body}`;
  return text.length <= RELEASE_NOTES_MAX
    ? text
    : `${text.slice(0, RELEASE_NOTES_MAX - 1)}…`;
}

/** Insert the version heading below `## [Unreleased]`. */
export function stampChangelog(
  changelog: string,
  version: string,
  date: string,
): string {
  if (!/^## \[Unreleased\]$/m.test(changelog)) {
    throw new Error('CHANGELOG.md has no "## [Unreleased]" heading');
  }
  return changelog.replace(
    /^## \[Unreleased\]$/m,
    `## [Unreleased]\n\n## [${version}] - ${date}`,
  );
}

export function prepareRelease(
  repoRoot: string,
  version: string,
  date: string,
): { from: string; to: string } {
  const manifestPath = join(repoRoot, PLUGIN_DIR, PLUGIN_MANIFEST);
  const marketplacePath = join(repoRoot, MARKETPLACE_MANIFEST);
  const changelogPath = join(repoRoot, 'CHANGELOG.md');

  const manifest = readJson<PluginManifest>(manifestPath);
  const from = manifest.version ?? '';
  if (!VERSION_RE.test(version)) {
    throw new Error(`'${version}' is not a valid X.Y.Z version`);
  }
  if (!isLogicalBump(from, version)) {
    throw new Error(
      `'${version}' is not a single patch, minor or major bump from '${from}'`,
    );
  }

  const changelog = readFileSync(changelogPath, 'utf-8');
  manifest.version = version;
  const ext = manifest.extensions?.['com.openai'];
  if (!ext) throw new Error('plugin.json has no extensions["com.openai"]');
  ext.publication = {
    ...ext.publication,
    release_notes: releaseNotes(version, unreleasedEntries(changelog)),
  };

  const marketplace = readJson<Marketplace>(marketplacePath);
  const entry = marketplace.plugins.find((p) => p.name === manifest.name);
  if (!entry || typeof entry.source !== 'object') {
    throw new Error(
      `marketplace.json has no object source for "${manifest.name}"`,
    );
  }
  entry.source.ref = `v${version}`;

  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(marketplacePath, `${JSON.stringify(marketplace, null, 2)}\n`);
  writeFileSync(changelogPath, stampChangelog(changelog, version, date));
  return { from, to: version };
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);

if (isMain) {
  const args = process.argv.slice(2);
  const version = args[0];
  const dateIdx = args.indexOf('--date');
  const date =
    dateIdx >= 0 ? args[dateIdx + 1] : new Date().toISOString().slice(0, 10);
  if (!version) {
    console.error(
      'Usage: node scripts/prepare-release.ts <version> [--date YYYY-MM-DD]',
    );
    process.exit(2);
  }
  try {
    const repoRoot = fileURLToPath(new URL('..', import.meta.url));
    const { from, to } = prepareRelease(repoRoot, version, date);
    console.log(`Prepared release ${from} -> ${to}`);
  } catch (e) {
    console.error(`::error::${(e as Error).message}`);
    process.exit(1);
  }
}
