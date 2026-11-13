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
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from '@jest/globals';
import {
  buildSkills,
  checkSkillsInSync,
  listSourceSkills,
} from '../scripts/build-plugin.ts';
import {
  contrastRatio,
  MARKETPLACE_MANIFEST,
  MCP_CONFIG,
  PLUGIN_DIR,
  PLUGIN_MANIFEST,
  validateRepo,
} from '../scripts/plugin-lib.ts';

/* eslint-disable @typescript-eslint/no-explicit-any -- JSON fixtures */
type Json = Record<string, any>;

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const pluginRoot = join(repoRoot, PLUGIN_DIR);

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function tempDir(): string {
  const d = mkdtempSync(join(tmpdir(), 'codex-plugin-test-'));
  dirs.push(d);
  return d;
}

function writeSkill(
  dir: string,
  frontmatter: string,
  files: Record<string, string> = {},
): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'SKILL.md'), `---\n${frontmatter}\n---\nBody\n`);
  for (const [f, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), content);
  }
}

function editJson(path: string, edit: (j: Json) => void): void {
  const j = JSON.parse(readFileSync(path, 'utf-8')) as Json;
  edit(j);
  writeFileSync(path, JSON.stringify(j));
}

// ---------------------------------------------------------------------------
// The real repo
// ---------------------------------------------------------------------------

describe('this repo', () => {
  it('passes marketplace and plugin validation', () => {
    expect(validateRepo(repoRoot)).toEqual([]);
  });

  it('has plugin skills in sync with skills/ (run npm run build)', () => {
    expect(checkSkillsInSync(repoRoot)).toEqual([]);
  });

  it('ships every synced skill, from every category', () => {
    const source = listSourceSkills(repoRoot);
    const shipped = readdirSync(join(pluginRoot, 'skills')).sort();
    expect(shipped).toEqual(source.map((s) => s.name).sort());
    const categories = new Set(source.map((s) => s.source.split('/')[1]));
    for (const c of [
      'cloud',
      'elasticsearch',
      'kibana',
      'observability',
      'security',
    ]) {
      expect(categories).toContain(c);
    }
  });

  it('has a CHANGELOG with an [Unreleased] section', () => {
    expect(readFileSync(join(repoRoot, 'CHANGELOG.md'), 'utf-8')).toMatch(
      /^## \[Unreleased\]$/m,
    );
  });
});

// ---------------------------------------------------------------------------
// build-plugin
// ---------------------------------------------------------------------------

describe('buildSkills', () => {
  it('flattens skills/<category>/<dir> into <plugin>/skills/<name>', () => {
    const repo = tempDir();
    writeSkill(
      join(repo, 'skills/cloud/onboarding'),
      'name: cloud-onboarding\ndescription: x',
      { 'references/api.md': 'api' },
    );
    writeSkill(
      join(repo, 'skills/kibana/kibana-cases'),
      'name: kibana-cases\ndescription: y',
    );
    const out = join(repo, PLUGIN_DIR);
    mkdirSync(join(out, 'skills/removed-upstream'), { recursive: true });

    const built = buildSkills(repo);

    expect(built.map((s) => s.name)).toEqual([
      'cloud-onboarding',
      'kibana-cases',
    ]);
    expect(readdirSync(join(out, 'skills')).sort()).toEqual([
      'cloud-onboarding',
      'kibana-cases',
    ]);
    expect(
      readFileSync(
        join(out, 'skills/cloud-onboarding/references/api.md'),
        'utf-8',
      ),
    ).toBe('api');
    expect(checkSkillsInSync(repo)).toEqual([]);
  });

  it('fails on duplicate frontmatter names across categories', () => {
    const repo = tempDir();
    writeSkill(join(repo, 'skills/a/one'), 'name: same\ndescription: x');
    writeSkill(join(repo, 'skills/b/two'), 'name: same\ndescription: y');
    expect(() => buildSkills(repo)).toThrow(/duplicate skill name "same"/);
  });

  it('fails on a SKILL.md at an unexpected depth instead of dropping it', () => {
    const repo = tempDir();
    writeSkill(join(repo, 'skills/a/one'), 'name: one\ndescription: x');
    writeSkill(join(repo, 'skills/a/group/deep'), 'name: deep\ndescription: x');
    expect(() => buildSkills(repo)).toThrow(
      /skills\/a\/group\/deep\/SKILL.md: expected skills\/<category>\/<dir>\/SKILL.md/,
    );
  });

  it('checkSkillsInSync reports missing, changed and unexpected files', () => {
    const repo = tempDir();
    writeSkill(join(repo, 'skills/a/one'), 'name: one\ndescription: x', {
      'ref.md': 'v1',
    });
    writeSkill(join(repo, 'skills/a/two'), 'name: two\ndescription: x');
    buildSkills(repo);
    writeFileSync(join(repo, 'skills/a/one/ref.md'), 'v2');
    rmSync(join(repo, PLUGIN_DIR, 'skills/two'), { recursive: true });
    writeFileSync(join(repo, PLUGIN_DIR, 'skills/one/stray.md'), 'x');
    expect(checkSkillsInSync(repo).sort()).toEqual([
      'changed: one/ref.md',
      'missing: two/SKILL.md',
      'unexpected: one/stray.md',
    ]);
  });
});

// ---------------------------------------------------------------------------
// validateRepo / validatePlugin, against fixtures copied from the repo
// ---------------------------------------------------------------------------

describe('validateRepo', () => {
  /**
   * A temp repo with the real marketplace and the real plugin's manifest, MCP
   * config and assets, plus one placeholder skill. `mutate(root, plugin)` edits
   * it; returns validateRepo's errors joined by newlines.
   */
  function fixture(
    mutate: (root: string, plugin: string) => void = () => {},
  ): string {
    const root = tempDir();
    const plugin = join(root, PLUGIN_DIR);
    cpSync(join(repoRoot, '.agents'), join(root, '.agents'), {
      recursive: true,
    });
    for (const p of [PLUGIN_MANIFEST, MCP_CONFIG, 'assets']) {
      cpSync(join(pluginRoot, p), join(plugin, p), { recursive: true });
    }
    writeSkill(
      join(plugin, 'skills/good-skill'),
      'name: good-skill\ndescription: Good.',
    );
    mutate(root, plugin);
    return validateRepo(root).join('\n');
  }
  const editManifest = (p: string, edit: (j: Json) => void) =>
    editJson(join(p, PLUGIN_MANIFEST), edit);
  const editInterface = (p: string, edit: (i: Json) => void) =>
    editManifest(p, (j) => edit(j.extensions['com.openai'].interface));

  it('accepts the fixture as-is', () => {
    expect(fixture()).toBe('');
  });

  it('requires plugin.json', () => {
    expect(fixture((_, p) => rmSync(join(p, PLUGIN_MANIFEST)))).toMatch(
      /plugin.json not found/,
    );
  });

  it('rejects a symlinked plugin.json', () => {
    const errors = fixture((r, p) => {
      cpSync(join(p, PLUGIN_MANIFEST), join(r, 'real.json'));
      rmSync(join(p, PLUGIN_MANIFEST));
      symlinkSync(join(r, 'real.json'), join(p, PLUGIN_MANIFEST));
    });
    expect(errors).toMatch(/must be a regular file, not a symlink/);
  });

  it('enforces the Agent Plugins schema (unknown root key, bad name)', () => {
    const errors = fixture((_, p) =>
      editManifest(p, (j) => {
        j.skills = './skills/';
        j.name = 'Elastic--Plugin';
      }),
    );
    expect(errors).toMatch(/schema: \/ must NOT have additional properties/);
    expect(errors).toMatch(/schema: \/name must match pattern/);
  });

  it('pins the 1.0.0 schema URL and requires semver', () => {
    const errors = fixture((_, p) =>
      editManifest(p, (j) => {
        j.$schema =
          'https://agent-plugins.org/schemas/1.1.0/plugin.schema.json';
        j.version = 'v1';
      }),
    );
    expect(errors).toMatch(
      /\$schema must be https:\/\/agent-plugins.org\/schemas\/1.0.0/,
    );
    expect(errors).toMatch(/version must be semver/);
  });

  it('enforces submission length limits on listing text', () => {
    const errors = fixture((_, p) =>
      editInterface(p, (i) => {
        i.displayName = 'x'.repeat(31);
        i.shortDescription = 'Build with Elasticsearch and Kibana';
      }),
    );
    expect(errors).toMatch(/displayName is 31 chars; limit 30/);
    expect(errors).toMatch(/shortDescription is 35 chars; limit 30/);
  });

  it('requires all four https listing URLs (MCP review)', () => {
    const errors = fixture((_, p) =>
      editInterface(p, (i) => {
        delete i.supportURL;
        i.privacyPolicyURL = 'http://www.elastic.co/legal/privacy-statement';
      }),
    );
    expect(errors).toMatch(/supportURL must be an https URL/);
    expect(errors).toMatch(/privacyPolicyURL must be an https URL/);
  });

  it('enforces defaultPrompt rules', () => {
    const errors = fixture((_, p) =>
      editInterface(p, (i) => {
        i.defaultPrompt = ['a', 'a', '@elastic do it', 'x'.repeat(129)];
      }),
    );
    expect(errors).toMatch(/more than 3 entries/);
    expect(errors).toMatch(/must be unique/);
    expect(errors).toMatch(/must not contain @mentions/);
    expect(errors).toMatch(/is 129 chars; limit 128/);
  });

  it('enforces brand color format and contrast', () => {
    const errors = fixture((_, p) =>
      editInterface(p, (i) => {
        i.brandColor = '#FEC514';
        i.brandColorDark = 'blue';
      }),
    );
    expect(errors).toMatch(
      /brandColor #FEC514 needs ≥2:1 contrast against #FFFFFF/,
    );
    expect(errors).toMatch(/brandColorDark must be #RRGGBB/);
  });

  it('checks icons exist and are square within size limits', () => {
    const errors = fixture((_, p) => {
      writeFileSync(
        join(p, 'assets/wide.svg'),
        '<svg viewBox="0 0 100 50"></svg>',
      );
      editInterface(p, (i) => {
        i.logo = './assets/missing.png';
        i.composerIcon = './assets/wide.svg';
      });
    });
    expect(errors).toMatch(
      /interface.logo .\/assets\/missing.png does not exist/,
    );
    expect(errors).toMatch(
      /composerIcon .\/assets\/wide.svg is 100x50; must be square/,
    );
  });

  it('requires exactly 5 positive and 3 negative review cases, and release notes', () => {
    const errors = fixture((_, p) =>
      editManifest(p, (j) => {
        const ext = j.extensions['com.openai'];
        ext.review.test_cases.positive.pop();
        ext.review.test_cases.negative[0].prompt = '';
        delete ext.publication;
      }),
    );
    expect(errors).toMatch(/positive has 4; MCP review needs exactly 5/);
    expect(errors).toMatch(/negative\[0\].prompt is required/);
    expect(errors).toMatch(/publication.release_notes is required/);
  });

  it('rejects an Agent Builder MCP server, extra servers, and headers', () => {
    const docs = {
      type: 'streamable-http',
      url: 'https://www.elastic.co/docs/_mcp/',
    };
    const variants: Json[] = [
      {
        'kibana-mcp': {
          type: 'streamable-http',
          url: 'https://kb.example.com/api/agent_builder/mcp',
        },
      },
      {
        'elastic-docs': docs,
        other: { type: 'streamable-http', url: 'https://example.com/mcp' },
      },
      {
        'elastic-docs': { ...docs, headers: { Authorization: 'Bearer x' } },
      },
    ];
    for (const mcpServers of variants) {
      const errors = fixture((_, p) =>
        editJson(join(p, MCP_CONFIG), (j) => {
          j.mcpServers = mcpServers;
        }),
      );
      expect(errors).toMatch(/mcpServers must be exactly/);
    }
  });

  it('rejects reviewer credentials and instructions in the package', () => {
    const errors = fixture((_, p) =>
      editManifest(p, (j) => {
        j.extensions['com.openai'].review.test_credentials = 'user:pass';
        j.extensions['com.openai'].reviewer_instructions = 'log in as';
      }),
    );
    expect(errors).toMatch(/test_credentials must not be in the package/);
    expect(errors).toMatch(/reviewer_instructions must not be in the package/);
  });

  it('accepts large square SVG icons and single-quoted viewBox', () => {
    const errors = fixture((_, p) => {
      writeFileSync(
        join(p, 'assets/big.svg'),
        "<svg viewBox='0 0 8000 8000'></svg>",
      );
      editInterface(p, (i) => {
        i.composerIcon = './assets/big.svg';
      });
    });
    expect(errors).toBe('');
  });

  it('rejects Codex-format leftovers, apps and hooks', () => {
    const errors = fixture((_, p) => {
      mkdirSync(join(p, '.codex-plugin'));
      writeFileSync(join(p, '.app.json'), '{}');
      writeFileSync(join(p, 'hooks.json'), '{}');
    });
    expect(errors).toMatch(/.codex-plugin must not exist/);
    expect(errors).toMatch(/.app.json must not be shipped/);
    expect(errors).toMatch(/hooks.json must not be shipped/);
  });

  it('requires flat skills whose folder equals the frontmatter name', () => {
    const errors = fixture((_, p) => {
      writeSkill(
        join(p, 'skills/category/nested'),
        'name: nested\ndescription: x',
      );
      writeSkill(
        join(p, 'skills/onboarding'),
        'name: cloud-onboarding\ndescription: x',
      );
    });
    expect(errors).toMatch(
      /skills\/category: missing SKILL.md \(skills must be flat/,
    );
    expect(errors).toMatch(
      /skills\/onboarding: folder must equal frontmatter name "cloud-onboarding"/,
    );
  });

  it('validates skill frontmatter against the Agent Skills spec', () => {
    const errors = fixture((_, p) => {
      writeSkill(join(p, 'skills/no-desc'), 'name: no-desc');
      writeSkill(
        join(p, 'skills/angle'),
        'name: angle\ndescription: use <thing>',
      );
      writeSkill(
        join(p, 'skills/long'),
        `name: long\ndescription: ${'x'.repeat(1025)}`,
      );
      writeSkill(
        join(p, 'skills/extra'),
        'name: extra\ndescription: x\nversion: 1',
      );
      writeSkill(join(p, 'skills/hidden'), 'name: hidden\ndescription: x', {
        '.env': 'S=1',
      });
    });
    expect(errors).toMatch(/skills\/no-desc: description is required/);
    expect(errors).toMatch(
      /skills\/angle: description must not contain < or >/,
    );
    expect(errors).toMatch(/skills\/long: description is 1025 chars/);
    expect(errors).toMatch(
      /skills\/extra: frontmatter key "version" is not in the Agent Skills spec/,
    );
    expect(errors).toMatch(
      /hidden file skills\/hidden\/.env must not be in the plugin package/,
    );
  });

  it('pins marketplace entries to the release tag, with valid policy and category', () => {
    const errors = fixture((r) =>
      editJson(join(r, MARKETPLACE_MANIFEST), (j) => {
        j.plugins[0].source = { source: 'local', path: './plugins/elastic' };
        j.plugins[0].policy = { installation: 'MAYBE', authentication: 'NO' };
        j.plugins[0].category = 'Productivity';
      }),
    );
    const version = JSON.parse(
      readFileSync(join(pluginRoot, PLUGIN_MANIFEST), 'utf-8'),
    ).version as string;
    expect(errors).toContain(
      `source must be ${JSON.stringify({
        source: 'git-subdir',
        url: 'https://github.com/elastic/codex-plugin.git',
        path: 'plugins/elastic',
        ref: `v${version}`,
      })}`,
    );
    expect(errors).toMatch(/policy.installation must be one of/);
    expect(errors).toMatch(/policy.authentication must be one of/);
    expect(errors).toMatch(/category must match/);
  });

  it('fails when the plugin version moves without the marketplace ref', () => {
    const errors = fixture((_, p) =>
      editManifest(p, (j) => {
        j.version = '9.9.9';
      }),
    );
    expect(errors).toMatch(/"ref":"v9.9.9"/);
  });

  it('reports a marketplace entry with no plugin directory', () => {
    const errors = fixture((r) =>
      editJson(join(r, MARKETPLACE_MANIFEST), (j) => {
        j.plugins.push({ ...j.plugins[0], name: 'ghost' });
      }),
    );
    expect(errors).toMatch(/"ghost": plugins\/ghost\/plugin.json not found/);
  });
});

describe('contrastRatio', () => {
  it('matches WCAG reference values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
    expect(contrastRatio('#0B64DD', '#FFFFFF')).toBeGreaterThan(4.5);
  });
});
