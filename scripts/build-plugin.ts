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
 * Flatten the synced skills into the plugin package:
 *
 *   skills/<category>/<dir>/SKILL.md  (synced from elastic/agent-skills)
 *     -> plugins/elastic/skills/<name>/SKILL.md  (generated, gitignored)
 *
 * The Agent Plugins format only discovers immediate children of `skills/`, and
 * the Agent Skills spec requires the folder name to equal the frontmatter
 * `name`, so each skill is copied to a folder named after its `name`.
 *
 * Usage: node scripts/build-plugin.ts
 */

import { cpSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

export const SOURCE_DIR = 'skills';
export const PLUGIN_DIR = 'plugins/elastic';

export interface SourceSkill {
  /** Repo-relative source directory, e.g. `skills/cloud/onboarding`. */
  source: string;
  /** Frontmatter name, e.g. `cloud-onboarding`. */
  name: string;
}

/** Parse the YAML frontmatter block at the top of a SKILL.md. */
export function parseFrontmatter(text: string): Record<string, unknown> {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) throw new Error('missing YAML frontmatter');
  const data: unknown = parseYaml(match[1]);
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('frontmatter is not a YAML mapping');
  }
  return data as Record<string, unknown>;
}

/**
 * List synced skills. Fails on a SKILL.md anywhere other than
 * `skills/<category>/<dir>/SKILL.md` (an upstream layout change) and on
 * duplicate names, rather than silently dropping or overwriting skills.
 */
export function listSourceSkills(repoRoot: string): SourceSkill[] {
  const base = join(repoRoot, SOURCE_DIR);
  if (!existsSync(base)) throw new Error(`${SOURCE_DIR}/ not found`);
  const skills: SourceSkill[] = [];
  const seen = new Map<string, string>();
  for (const f of readdirSync(base, { recursive: true }) as string[]) {
    const parts = f.replace(/\\/g, '/').split('/');
    if (parts[parts.length - 1] !== 'SKILL.md') continue;
    const source = `${SOURCE_DIR}/${parts.slice(0, -1).join('/')}`;
    if (parts.length !== 3) {
      throw new Error(
        `${source}/SKILL.md: expected ${SOURCE_DIR}/<category>/<dir>/SKILL.md`,
      );
    }
    const { name } = parseFrontmatter(
      readFileSync(join(repoRoot, source, 'SKILL.md'), 'utf-8'),
    );
    if (typeof name !== 'string' || name === '') {
      throw new Error(`${source}/SKILL.md: frontmatter name is missing`);
    }
    const prev = seen.get(name);
    if (prev) {
      throw new Error(
        `duplicate skill name "${name}" in ${prev} and ${source}`,
      );
    }
    seen.set(name, source);
    skills.push({ source, name });
  }
  return skills.sort((a, b) => a.name.localeCompare(b.name));
}

/** Rebuild `plugins/elastic/skills/` from the synced sources. */
export function buildSkills(repoRoot: string): SourceSkill[] {
  const skills = listSourceSkills(repoRoot);
  const out = join(repoRoot, PLUGIN_DIR, 'skills');
  rmSync(out, { recursive: true, force: true });
  for (const s of skills) {
    cpSync(join(repoRoot, s.source), join(out, s.name), { recursive: true });
  }
  return skills;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const repoRoot = fileURLToPath(new URL('..', import.meta.url));
  const skills = buildSkills(repoRoot);
  console.log(`Built ${skills.length} skills into ${PLUGIN_DIR}/skills/.`);
}
