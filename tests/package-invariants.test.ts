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
 * Invariants of the plugin package. The repository root is the plugin root
 * (Agent Plugins 1.0), so these read the working tree directly.
 *
 * Codex has no offline validator; scripts/codex-smoke-test.sh covers the real
 * loader. These tests pin the rules that the loader doesn't enforce but OpenAI's
 * public submission does, with their sources:
 *  [SUB] https://developers.openai.com/plugins/deploy/submission#manifest-fields
 *  [SKL] https://agentskills.io/specification
 *  [APS] https://agent-plugins.org/specification
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from '@jest/globals';
import { parseFrontmatter } from './frontmatter.ts';

/* eslint-disable @typescript-eslint/no-explicit-any -- JSON manifests */
type Json = Record<string, any>;

const pluginDir = fileURLToPath(new URL('..', import.meta.url));
const readJson = (p: string): Json =>
  JSON.parse(readFileSync(join(pluginDir, p), 'utf-8')) as Json;

const manifest = readJson('plugin.json');
const openai = manifest.extensions['com.openai'] as Json;
const ui = openai.interface as Json;

/** mcp.json server field -> its mcp_config.json (Google Antigravity) name. */
const ANTIGRAVITY_FIELD_MAP: Readonly<Record<string, string>> = {
  url: 'serverUrl',
  headers: 'headers',
  command: 'command',
  args: 'args',
  env: 'env',
};

/** mcp.json server fields Antigravity has no equivalent for; left out of mcp_config.json. */
const ANTIGRAVITY_UNMAPPABLE_FIELDS: readonly string[] = [
  'type', // Antigravity infers the transport from serverUrl or command
];

/** Width/height from a PNG header or an SVG viewBox. */
function iconSize(path: string): { width: number; height: number } {
  const buf = readFileSync(path);
  if (path.endsWith('.png')) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  const vb = /viewBox=["'][-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)["']/.exec(
    buf.toString('utf-8'),
  );
  if (!vb) throw new Error(`${path}: no viewBox`);
  return { width: Number(vb[1]), height: Number(vb[2]) };
}

describe('plugin.json', () => {
  it('uses the Agent Plugins 1.0.0 schema [APS]', () => {
    expect(manifest.$schema).toBe(
      'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
    );
  });

  it('has only Agent Plugins root keys [APS]', () => {
    const allowed = [
      '$schema',
      'name',
      'version',
      'description',
      'author',
      'homepage',
      'repository',
      'license',
      'keywords',
      'extensions',
    ];
    expect(Object.keys(manifest).filter((k) => !allowed.includes(k))).toEqual(
      [],
    );
  });

  it('has a submittable name and a semver version', () => {
    expect(manifest.name).toBe('elastic');
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('points at this repository', () => {
    for (const key of ['homepage', 'repository']) {
      expect(manifest[key]).toBe('https://github.com/elastic/agent-plugin');
    }
  });

  it('listing text is within submission limits [SUB]', () => {
    expect(ui.displayName.length).toBeLessThanOrEqual(30);
    expect(ui.shortDescription.length).toBeLessThanOrEqual(30);
    expect(ui.longDescription.length).toBeLessThanOrEqual(4000);
    expect(ui.developerName.length).toBeLessThanOrEqual(80);
    expect(manifest.description.length).toBeLessThanOrEqual(4000);
    expect(ui.category).toBeTruthy();
  });

  it('has at most 20 capabilities of at most 120 chars [SUB]', () => {
    const capabilities = ui.capabilities as string[];
    expect(capabilities.length).toBeLessThanOrEqual(20);
    for (const c of capabilities) expect(c.length).toBeLessThanOrEqual(120);
  });

  it('brand color is #RRGGBB with at least 2:1 contrast against white [SUB]', () => {
    expect(ui.brandColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
    // WCAG relative luminance; contrast against white = 1.05 / (L + 0.05).
    const channel = (hex: string): number => {
      const c = parseInt(hex, 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const [r, g, b] = [1, 3, 5].map((i) =>
      channel((ui.brandColor as string).slice(i, i + 2)),
    );
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    expect(1.05 / (luminance + 0.05)).toBeGreaterThanOrEqual(2);
  });

  it('has the four https listing URLs MCP review requires [SUB]', () => {
    for (const key of [
      'websiteURL',
      'supportURL',
      'privacyPolicyURL',
      'termsOfServiceURL',
    ]) {
      expect(ui[key]).toMatch(/^https:\/\//);
    }
  });

  it('has at most 3 unique starter prompts of at most 128 chars [SUB]', () => {
    const prompts = ui.defaultPrompt as string[];
    expect(prompts.length).toBeLessThanOrEqual(3);
    expect(new Set(prompts).size).toBe(prompts.length);
    for (const p of prompts) expect(p.length).toBeLessThanOrEqual(128);
  });

  it('has square logo and composer icons of at least 48px, under ./assets [SUB]', () => {
    for (const key of ['logo', 'composerIcon']) {
      expect(ui[key]).toMatch(/^\.\/assets\//);
      const path = join(pluginDir, ui[key]);
      expect(existsSync(path)).toBe(true);
      const { width, height } = iconSize(path);
      expect(width).toBe(height);
      expect(width).toBeGreaterThanOrEqual(48);
    }
  });

  it('has exactly 5 positive and 3 negative MCP review cases [SUB]', () => {
    const { positive, negative } = openai.review.test_cases;
    expect(positive).toHaveLength(5);
    expect(negative).toHaveLength(3);
    for (const c of positive) {
      expect(c.prompt && c.tools_triggered && c.expected_behavior).toBeTruthy();
    }
    for (const c of negative) expect(c.prompt && c.description).toBeTruthy();
  });
});

describe('package contents', () => {
  it('ships only the Elastic Docs MCP server: no Agent Builder MCP, auth or headers', () => {
    expect(readJson('mcp.json')).toEqual({
      $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
      mcpServers: {
        'elastic-docs': {
          type: 'streamable-http',
          url: 'https://www.elastic.co/docs/_mcp/',
        },
      },
    });
  });

  it('mcp_config.json (Google Antigravity) mirrors mcp.json server by server', () => {
    const toAntigravity = (key: string, server: Json): Json => {
      const out: Json = {};
      for (const [field, value] of Object.entries(server)) {
        if (ANTIGRAVITY_UNMAPPABLE_FIELDS.includes(field)) continue;
        const target = ANTIGRAVITY_FIELD_MAP[field];
        if (!target) {
          throw new Error(
            `mcp.json ${key}.${field}: add it to ANTIGRAVITY_FIELD_MAP or ANTIGRAVITY_UNMAPPABLE_FIELDS`,
          );
        }
        out[target] = value;
      }
      return out;
    };
    const expected = Object.fromEntries(
      Object.entries(readJson('mcp.json').mcpServers as Json).map(
        ([key, server]) => [key, toAntigravity(key, server)],
      ),
    );
    expect(readJson('mcp_config.json')).toEqual({ mcpServers: expected });
  });

  it('has no apps, hooks, or client-specific manifests (they block submission or are ignored)', () => {
    for (const f of [
      '.app.json',
      'hooks',
      'hooks.json',
      '.codex-plugin',
      '.claude-plugin',
      '.cursor-plugin',
    ]) {
      expect(existsSync(join(pluginDir, f))).toBe(false);
    }
  });

  it('scripts/plugin-files.sh lists exactly the package paths', () => {
    const sh = readFileSync(
      join(pluginDir, 'scripts/plugin-files.sh'),
      'utf-8',
    );
    const match = /^PLUGIN_FILES=\(([^)]*)\)/m.exec(sh);
    expect(match).not.toBeNull();
    expect(match![1].trim().split(/\s+/)).toEqual([
      'plugin.json',
      'mcp.json',
      'mcp_config.json',
      'assets',
      'skills',
      'LICENSE',
      'NOTICE.txt',
    ]);
  });
});

describe('skills', () => {
  const skillsDir = join(pluginDir, 'skills');
  const dirs = readdirSync(skillsDir).filter((d) =>
    statSync(join(skillsDir, d)).isDirectory(),
  );

  it('is the flat layout synced from agent-skills: every entry is a skill [APS]', () => {
    // A nested skills/<category>/<dir>/ sync (the agent-skills source layout)
    // would leave category folders without a SKILL.md here.
    expect(dirs.length).toBeGreaterThan(0);
    for (const d of dirs) {
      expect(existsSync(join(skillsDir, d, 'SKILL.md'))).toBe(true);
    }
    expect(readdirSync(skillsDir).filter((f) => !dirs.includes(f))).toEqual([]);
  });

  it.each(dirs)('%s meets the Agent Skills spec [SKL]', (dir) => {
    const fm = parseFrontmatter(
      readFileSync(join(skillsDir, dir, 'SKILL.md'), 'utf-8'),
    );
    expect(fm.name).toBe(dir);
    expect(dir).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(dir.length).toBeLessThanOrEqual(64);
    expect(typeof fm.description).toBe('string');
    expect((fm.description as string).length).toBeLessThanOrEqual(1024);
  });
});
