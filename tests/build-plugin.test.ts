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

import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from '@jest/globals';
import { buildSkills, PLUGIN_DIR } from '../scripts/build-plugin.ts';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function repo(): string {
  const d = mkdtempSync(join(tmpdir(), 'codex-plugin-build-'));
  dirs.push(d);
  return d;
}

function writeSkill(
  dir: string,
  name: string,
  extra: Record<string, string> = {},
) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'SKILL.md'),
    `---\nname: ${name}\ndescription: d\n---\nBody\n`,
  );
  for (const [f, content] of Object.entries(extra)) {
    mkdirSync(join(dir, f, '..'), { recursive: true });
    writeFileSync(join(dir, f), content);
  }
}

describe('buildSkills', () => {
  it('flattens skills/<category>/<dir> into plugins/elastic/skills/<name>', () => {
    const root = repo();
    writeSkill(join(root, 'skills/cloud/onboarding'), 'cloud-onboarding', {
      'references/api.md': 'api',
    });
    writeSkill(join(root, 'skills/kibana/kibana-cases'), 'kibana-cases');
    const out = join(root, PLUGIN_DIR, 'skills');
    mkdirSync(join(out, 'removed-upstream'), { recursive: true });

    expect(buildSkills(root).map((s) => s.name)).toEqual([
      'cloud-onboarding',
      'kibana-cases',
    ]);
    expect(readdirSync(out).sort()).toEqual([
      'cloud-onboarding',
      'kibana-cases',
    ]);
    expect(
      readFileSync(join(out, 'cloud-onboarding/references/api.md'), 'utf-8'),
    ).toBe('api');
  });

  it('fails on duplicate names across categories', () => {
    const root = repo();
    writeSkill(join(root, 'skills/cloud/onboarding'), 'onboarding');
    writeSkill(join(root, 'skills/observability/onboarding'), 'onboarding');
    expect(() => buildSkills(root)).toThrow(
      /duplicate skill name "onboarding"/,
    );
  });

  it('fails on a SKILL.md at an unexpected depth instead of dropping it', () => {
    const root = repo();
    writeSkill(join(root, 'skills/kibana/group/deep'), 'deep');
    expect(() => buildSkills(root)).toThrow(
      /skills\/kibana\/group\/deep\/SKILL.md: expected skills\/<category>\/<dir>\/SKILL.md/,
    );
  });
});
