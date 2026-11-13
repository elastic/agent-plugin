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
 * Flatten the synced skills into the plugin package.
 *
 *   skills/<category>/<dir>/SKILL.md          (synced from elastic/agent-skills)
 *     -> plugins/elastic/skills/<name>/SKILL.md (generated, committed)
 *
 * The Agent Plugins format only discovers immediate children of `skills/`, and
 * the Agent Skills spec requires the folder name to equal the frontmatter
 * `name`, so each skill is copied to a folder named after its `name`.
 * The output is committed because Codex Git marketplaces serve the repo as-is.
 *
 * Usage: node scripts/build-plugin.ts [--check]
 *   --check  exit 1 if the committed output differs from a fresh build
 */

import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listFiles, parseFrontmatter, PLUGIN_DIR } from './plugin-lib.ts';

export const SOURCE_DIR = 'skills';

export interface SourceSkill {
  /** Repo-relative source directory, e.g. `skills/cloud/onboarding`. */
  source: string;
  /** Frontmatter name, e.g. `cloud-onboarding`. */
  name: string;
}

/** List synced skills at `skills/<category>/<dir>/SKILL.md`. */
export function listSourceSkills(repoRoot: string): SourceSkill[] {
  const base = join(repoRoot, SOURCE_DIR);
  if (!existsSync(base)) throw new Error(`${SOURCE_DIR}/ not found`);
  // Anything other than skills/<category>/<dir>/SKILL.md means the upstream
  // layout changed; fail rather than silently dropping skills.
  for (const f of readdirSync(base, { recursive: true }) as string[]) {
    const parts = f.replace(/\\/g, '/').split('/');
    if (parts[parts.length - 1] === 'SKILL.md' && parts.length !== 3) {
      throw new Error(
        `${SOURCE_DIR}/${parts.join('/')}: expected ${SOURCE_DIR}/<category>/<dir>/SKILL.md`,
      );
    }
  }
  const skills: SourceSkill[] = [];
  for (const category of readdirSync(base, { withFileTypes: true })) {
    if (!category.isDirectory()) continue;
    for (const dir of readdirSync(join(base, category.name), {
      withFileTypes: true,
    })) {
      const source = `${SOURCE_DIR}/${category.name}/${dir.name}`;
      const skillMd = join(repoRoot, source, 'SKILL.md');
      if (!dir.isDirectory() || !existsSync(skillMd)) continue;
      const { name } = parseFrontmatter(readFileSync(skillMd, 'utf-8'));
      if (typeof name !== 'string' || name === '') {
        throw new Error(`${source}/SKILL.md: frontmatter name is missing`);
      }
      skills.push({ source, name });
    }
  }
  return skills.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Build `<outPluginDir>/skills/` from the synced sources. Replaces the whole
 * directory so skills removed upstream disappear. Returns the built skills.
 */
export function buildSkills(
  repoRoot: string,
  outPluginDir = join(repoRoot, PLUGIN_DIR),
): SourceSkill[] {
  const skills = listSourceSkills(repoRoot);
  const seen = new Map<string, string>();
  for (const s of skills) {
    const prev = seen.get(s.name);
    if (prev) {
      throw new Error(
        `duplicate skill name "${s.name}" in ${prev} and ${s.source}`,
      );
    }
    seen.set(s.name, s.source);
  }
  const out = join(outPluginDir, 'skills');
  rmSync(out, { recursive: true, force: true });
  for (const s of skills) {
    cpSync(join(repoRoot, s.source), join(out, s.name), { recursive: true });
  }
  return skills;
}

/**
 * Compare the committed `plugins/elastic/skills/` with a fresh build.
 * Returns human-readable differences (empty when in sync).
 */
export function checkSkillsInSync(repoRoot: string): string[] {
  const tmp = mkdtempSync(join(tmpdir(), 'codex-plugin-build-'));
  try {
    buildSkills(repoRoot, tmp);
    const fresh = join(tmp, 'skills');
    const committed = join(repoRoot, PLUGIN_DIR, 'skills');
    if (!existsSync(committed)) return [`${PLUGIN_DIR}/skills/ is missing`];
    const a = new Set(listFiles(fresh));
    const b = new Set(listFiles(committed));
    const diffs: string[] = [];
    for (const f of a) {
      if (!b.has(f)) diffs.push(`missing: ${f}`);
      else if (
        !readFileSync(join(fresh, f)).equals(readFileSync(join(committed, f)))
      ) {
        diffs.push(`changed: ${f}`);
      }
    }
    for (const f of b) if (!a.has(f)) diffs.push(`unexpected: ${f}`);
    return diffs;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);

if (isMain) {
  const repoRoot = fileURLToPath(new URL('..', import.meta.url));
  if (process.argv.includes('--check')) {
    const diffs = checkSkillsInSync(repoRoot);
    if (diffs.length > 0) {
      console.error(
        `${PLUGIN_DIR}/skills/ is out of date with ${SOURCE_DIR}/ (${diffs.length} difference(s)):`,
      );
      for (const d of diffs.slice(0, 50)) console.error(`  ${d}`);
      console.error('\nRun `npm run build` and commit the result.');
      process.exit(1);
    }
    console.log(`${PLUGIN_DIR}/skills/ is up to date.`);
  } else {
    const skills = buildSkills(repoRoot);
    console.log(`Built ${skills.length} skills into ${PLUGIN_DIR}/skills/.`);
  }
}
