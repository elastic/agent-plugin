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
 * Grouped by who imposes the rule, so a new client adds a group rather than
 * growing the others:
 *  - the open format, which every client reads
 *    [APS] https://agent-plugins.org/specification
 *  - the OpenAI plugin directory, whose submission checks the Codex loader
 *    doesn't enforce (scripts/codex-smoke-test.sh covers the loader itself)
 *    [SUB] https://developers.openai.com/plugins/deploy/submission#manifest-fields
 */

import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from '@jest/globals';

/* eslint-disable @typescript-eslint/no-explicit-any -- JSON manifests */
type Json = Record<string, any>;

const pluginDir = fileURLToPath(new URL('..', import.meta.url));
const readJson = (p: string): Json =>
  JSON.parse(readFileSync(join(pluginDir, p), 'utf-8')) as Json;

const manifest = readJson('plugin.json');
const openai = manifest.extensions['com.openai'] as Json;
const ui = openai.interface as Json;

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

describe('Agent Plugins format (all clients)', () => {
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

  it('ships only the Elastic MCP service with URL-based OAuth discovery', () => {
    // The Elastic MCP service (mcp.elastic.co) is OAuth 2.1 protected. Clients
    // discover the authorization server from its 401 challenge, so the entry
    // carries a URL and nothing else: no client ID, secret, token or header.
    expect(readJson('mcp.json')).toEqual({
      $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
      mcpServers: {
        elastic: {
          type: 'streamable-http',
          url: 'https://mcp.elastic.co/mcp',
        },
      },
    });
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

  it('keeps the Antigravity manifest in step with plugin.json [AGY]', () => {
    // Antigravity needs top-level displayName, logo and suggestedPrompts, which
    // plugin.json can't carry. Its manifest takes precedence, so it mirrors
    // plugin.json, and needs the $schema (for mcp.json) and a version.
    const agy = readJson('.antigravity-plugin/plugin.json');
    expect(agy.$schema).toBe(manifest.$schema);
    for (const key of [
      'name',
      'version',
      'description',
      'author',
      'homepage',
      'repository',
      'license',
      'keywords',
    ]) {
      expect(agy[key]).toEqual(manifest[key]);
    }
    expect(agy.displayName).toBe(ui.displayName);
    expect(agy.suggestedPrompts).toEqual(ui.defaultPrompt);
    expect(agy.logo).toMatch(/^assets\//);
    expect(existsSync(join(pluginDir, agy.logo))).toBe(true);
  });

  it('adds the Antigravity manifest only to the Antigravity ZIP [AGY]', () => {
    const work = mkdtempSync(join(tmpdir(), 'elastic-package-test-'));
    const archive = join(work, `elastic-agent-plugin-${manifest.version}`);
    const standard = join(work, 'standard');
    const agy = join(work, 'antigravity');
    try {
      execFileSync('bash', [
        join(pluginDir, 'scripts/package-plugin.sh'),
        '--target',
        'antigravity',
        work,
      ]);
      expect(existsSync(`${archive}-openai-submission.zip`)).toBe(false);
      execFileSync('unzip', ['-q', `${archive}.zip`, '-d', standard]);
      execFileSync('unzip', ['-q', `${archive}-antigravity.zip`, '-d', agy]);
      expect(existsSync(join(standard, '.antigravity-plugin'))).toBe(false);
      const agyManifest = join(agy, '.antigravity-plugin/plugin.json');
      expect(readFileSync(agyManifest, 'utf8')).toBe(
        readFileSync(
          join(pluginDir, '.antigravity-plugin/plugin.json'),
          'utf8',
        ),
      );
      rmSync(join(agy, '.antigravity-plugin'), { recursive: true });
      execFileSync('diff', ['-qr', standard, agy]);
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  });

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
});

describe('OpenAI plugin directory submission', () => {
  it('adds only the required OAuth settings to the portal ZIP [SUB]', () => {
    // https://developers.openai.com/plugins/deploy/submission#configure-authentication-for-submission
    const work = mkdtempSync(join(tmpdir(), 'elastic-package-test-'));
    const archive = join(work, `elastic-agent-plugin-${manifest.version}`);
    const standard = join(work, 'standard');
    const portal = join(work, 'portal');
    try {
      execFileSync('bash', [
        join(pluginDir, 'scripts/package-plugin.sh'),
        '--target',
        'openai',
        work,
      ]);
      execFileSync('unzip', ['-q', `${archive}.zip`, '-d', standard]);
      execFileSync('unzip', [
        '-q',
        `${archive}-openai-submission.zip`,
        '-d',
        portal,
      ]);
      const standardMcp = join(standard, 'mcp.json');
      const portalMcp = join(portal, 'mcp.json');
      const source = readFileSync(join(pluginDir, 'mcp.json'), 'utf8');
      expect(readFileSync(standardMcp, 'utf8')).toBe(source);
      const expected = JSON.parse(source);
      expected.mcpServers.elastic.extensions = {
        'com.openai': {
          auth: {
            type: 'oauth',
            authorizationUrl:
              'https://oauth.iam.us-east-1.aws.svc.elastic.cloud/oauth2/authorize',
            tokenUrl:
              'https://oauth.iam.us-east-1.aws.svc.elastic.cloud/oauth2/token',
            client: { mode: 'cimd' },
          },
        },
      };
      expect(JSON.parse(readFileSync(portalMcp, 'utf8'))).toEqual(expected);
      // With the one intentional difference removed, both trees must match byte for byte.
      copyFileSync(standardMcp, portalMcp);
      execFileSync('diff', ['-qr', standard, portal]);
    } finally {
      rmSync(work, { recursive: true, force: true });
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

  it('has exactly 5 positive and 3 negative review cases for elastic [SUB]', () => {
    // OpenAI imports plugin-level test_cases for packages with one MCP server.
    const { positive, negative } = openai.review.test_cases;
    expect(positive).toHaveLength(5);
    expect(negative).toHaveLength(3);
    const nonblank = expect.stringMatching(/\S/);
    const reviewToolNames = ['discover_tool', 'execute_read', 'list_projects'];
    for (const testCase of positive) {
      expect(testCase).toMatchObject({
        description: nonblank,
        prompt: nonblank,
        tools_triggered: nonblank,
        expected_behavior: nonblank,
      });
      for (const toolName of testCase.tools_triggered.split(',')) {
        expect(reviewToolNames).toContain(toolName.trim());
      }
    }
    for (const testCase of negative) {
      expect(testCase).toMatchObject({
        description: nonblank,
        prompt: nonblank,
      });
    }
  });
});
