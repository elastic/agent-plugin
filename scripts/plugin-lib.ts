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
 * Validation for the Codex plugin package and the repo marketplace.
 *
 * Codex ships no offline validator, so this encodes, with sources:
 *  - the Agent Plugins 1.0.0 JSON schemas (vendored in schemas/), [AP]
 *  - OpenAI's public-submission limits, [SUB]
 *    https://developers.openai.com/plugins/deploy/submission#manifest-fields
 *  - the Agent Skills spec, [SKL] https://agentskills.io/specification
 *  - this plugin's own scope (issue #211: skills + Elastic Docs MCP only).
 * scripts/codex-smoke-test.sh covers the real Codex loader.
 */

import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  statSync,
} from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';
import { parse as parseYaml } from 'yaml';

export const PLUGIN_DIR = 'plugins/elastic';
export const PLUGIN_MANIFEST = 'plugin.json';
export const MCP_CONFIG = 'mcp.json';
export const MARKETPLACE_MANIFEST = '.agents/plugins/marketplace.json';
export const REPO_GIT_URL = 'https://github.com/elastic/codex-plugin.git';

export const PLUGIN_SCHEMA_URL =
  'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json';
export const MCP_SCHEMA_URL =
  'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json';

/** The only MCP server this plugin may ship (issue #211). */
export const DOCS_MCP = {
  name: 'elastic-docs',
  url: 'https://www.elastic.co/docs/_mcp/',
} as const;

export const LIMITS = {
  descriptionMax: 4000, // [SUB]
  authorNameMax: 120, // [SUB]
  urlMax: 1024, // [SUB] listing URLs
  displayNameMax: 30, // [SUB]
  shortDescriptionMax: 30, // [SUB]
  longDescriptionMax: 4000, // [SUB]
  developerNameMax: 80, // [SUB]
  capabilitiesMax: 20, // [SUB]
  capabilityLengthMax: 120, // [SUB]
  defaultPromptMax: 3, // [SUB]
  defaultPromptLengthMax: 128, // [SUB]
  iconBytesMax: 5 * 1024 * 1024, // [SUB]
  iconPxMin: 48, // [SUB]
  iconPxMax: 4096, // [SUB]
  brandContrastMin: 2, // [SUB]
  positiveTestCases: 5, // [SUB] initial MCP review
  negativeTestCases: 3, // [SUB] initial MCP review
  skillNameMax: 64, // [SKL]
  skillDescriptionMax: 1024, // [SKL]
  skillCompatibilityMax: 500, // [SKL]
} as const;

/** Frontmatter keys allowed by the Agent Skills spec. [SKL] */
export const SKILL_FRONTMATTER_KEYS: readonly string[] = [
  'name',
  'description',
  'license',
  'compatibility',
  'metadata',
  'allowed-tools',
];

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TestCase {
  description?: string;
  prompt?: string;
  tools_triggered?: string;
  expected_behavior?: string;
}

export interface OpenAIExtension {
  interface?: Record<string, unknown>;
  review?: {
    test_cases?: { positive?: TestCase[]; negative?: TestCase[] };
    demo_recording_url?: string;
  };
  publication?: { release_notes?: string; countries?: string[] };
  onboardingSkill?: string;
}

export interface PluginManifest {
  $schema: string;
  name: string;
  version?: string;
  description?: string;
  author?: { name?: string; email?: string; url?: string };
  homepage?: string;
  repository?: string;
  license?: string;
  keywords?: string[];
  extensions?: Record<string, unknown> & { 'com.openai'?: OpenAIExtension };
}

export interface McpConfig {
  $schema: string;
  mcpServers: Record<string, Record<string, unknown>>;
}

export interface MarketplacePluginEntry {
  name: string;
  source:
    { source: string; path?: string; url?: string; ref?: string } | string;
  policy?: { installation?: string; authentication?: string };
  category?: string;
}

export interface Marketplace {
  name: string;
  interface?: { displayName?: string };
  plugins: MarketplacePluginEntry[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf-8')) as T;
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

/** Recursively list files under `dir`, relative to `dir`, with `/` separators. */
export function listFiles(dir: string): string[] {
  return (readdirSync(dir, { recursive: true }) as string[])
    .map((f) => f.replace(/\\/g, '/'))
    .filter((f) => statSync(join(dir, f)).isFile())
    .sort();
}

const schemaDir = fileURLToPath(
  new URL('../schemas/agent-plugins/1.0.0/', import.meta.url),
);
// ajv-formats is CJS; under ESM its callable may sit on `.default`.
const addFormats = ((addFormatsModule as unknown as { default?: unknown })
  .default ?? addFormatsModule) as (ajv: Ajv2020) => Ajv2020;
const ajv = addFormats(new Ajv2020({ allErrors: true, strict: false }));
const validatePluginSchema = ajv.compile(
  readJson(join(schemaDir, 'plugin.schema.json')),
);
const validateMcpSchema = ajv.compile(
  readJson(join(schemaDir, 'mcp.schema.json')),
);

function schemaErrors(
  file: string,
  validate: typeof validatePluginSchema,
  data: unknown,
): string[] {
  if (validate(data)) return [];
  return (validate.errors ?? []).map(
    (e) => `${file}: schema: ${e.instancePath || '/'} ${e.message ?? ''}`,
  );
}

const SEMVER_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/;
const SKILL_NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
// OpenAI also accepts JPEG and WebP; we only ship (and can measure) PNG and SVG.
const ICON_EXTENSIONS = ['.png', '.svg'];

function isHttpsUrl(u: unknown): u is string {
  if (typeof u !== 'string') return false;
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

function isPluginRelative(p: unknown): p is string {
  return (
    typeof p === 'string' && p.startsWith('./') && !p.split('/').includes('..')
  );
}

/** WCAG contrast ratio between two #RRGGBB colors. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Width/height of a PNG or SVG icon, or undefined if unknown. */
export function imageSize(
  path: string,
): { width: number; height: number } | undefined {
  const ext = extname(path).toLowerCase();
  if (ext === '.png') {
    const buf = readFileSync(path);
    if (buf.toString('ascii', 1, 4) !== 'PNG') return undefined;
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (ext === '.svg') {
    const text = readFileSync(path, 'utf-8');
    const vb =
      /viewBox=["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/.exec(
        text,
      );
    if (vb) return { width: Number(vb[1]), height: Number(vb[2]) };
    const w = /<svg[^>]*\swidth=["']([\d.]+)(?:px)?["']/.exec(text);
    const h = /<svg[^>]*\sheight=["']([\d.]+)(?:px)?["']/.exec(text);
    if (w && h) return { width: Number(w[1]), height: Number(h[1]) };
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Plugin validation
// ---------------------------------------------------------------------------

/** Validate one plugin directory (`plugins/<name>`). Returns problems found. */
export function validatePlugin(root: string): string[] {
  const errors: string[] = [];
  const err = (m: string) => errors.push(m);

  // --- plugin.json --------------------------------------------------------
  const manifestPath = join(root, PLUGIN_MANIFEST);
  if (!existsSync(manifestPath)) return [`${PLUGIN_MANIFEST} not found`];
  if (lstatSync(manifestPath).isSymbolicLink()) {
    err(`${PLUGIN_MANIFEST} must be a regular file, not a symlink`); // [AP]
  }
  let m: PluginManifest;
  try {
    m = readJson<PluginManifest>(manifestPath);
  } catch (e) {
    return [`${PLUGIN_MANIFEST} is not valid JSON: ${String(e)}`];
  }
  errors.push(...schemaErrors(PLUGIN_MANIFEST, validatePluginSchema, m));

  // Codex supports only the 1.0.0 schema; declaring 1.1.0 is a load error.
  if (m.$schema !== PLUGIN_SCHEMA_URL) {
    err(`${PLUGIN_MANIFEST}: $schema must be ${PLUGIN_SCHEMA_URL}`);
  }
  if (typeof m.version !== 'string' || !SEMVER_RE.test(m.version)) {
    err(`${PLUGIN_MANIFEST}: version must be semver`);
  }
  if (!m.description || m.description.length > LIMITS.descriptionMax) {
    err(
      `${PLUGIN_MANIFEST}: description is required, ≤${LIMITS.descriptionMax} chars`,
    );
  }
  if (!m.author?.name || m.author.name.length > LIMITS.authorNameMax) {
    err(
      `${PLUGIN_MANIFEST}: author.name is required, ≤${LIMITS.authorNameMax} chars`,
    );
  }
  for (const [key, value] of [
    ['homepage', m.homepage],
    ['repository', m.repository],
    ['author.url', m.author?.url],
  ] as const) {
    if (value !== undefined && (!isHttpsUrl(value) || value.length > 2048)) {
      err(`${PLUGIN_MANIFEST}: ${key} must be an https URL (≤2048 chars)`);
    }
  }
  // Apps and lifecycle hooks block public submission. [SUB]
  for (const f of ['.app.json', 'hooks', 'hooks.json']) {
    if (existsSync(join(root, f))) {
      err(`${f} must not be shipped (blocks directory submission)`);
    }
  }
  // A .codex-plugin/plugin.json is ignored once extensions.com.openai exists,
  // so shipping one would only invite drift.
  for (const f of ['.codex-plugin', '.mcp.json']) {
    if (existsSync(join(root, f))) {
      err(`${f} must not exist; this plugin uses the Agent Plugins format`);
    }
  }

  // No hidden files anywhere in the package (they would ship in the ZIP).
  for (const f of listFiles(root)) {
    if (f.split('/').some((seg) => seg.startsWith('.'))) {
      err(`hidden file ${f} must not be in the plugin package`);
    }
  }

  // --- extensions.com.openai ----------------------------------------------
  const ext = m.extensions?.['com.openai'];
  if (!ext) {
    err(`${PLUGIN_MANIFEST}: extensions["com.openai"] is required`);
  } else {
    // Reviewer access is entered in the dashboard; the upload rejects these. [SUB]
    const review = (ext.review ?? {}) as Record<string, unknown>;
    for (const k of ['test_credentials', 'reviewer_instructions']) {
      if (k in review || k in ext) {
        err(`extensions["com.openai"]: ${k} must not be in the package`);
      }
    }
    errors.push(...validateInterface(root, ext.interface));
    errors.push(...validateReview(ext));
    if (
      ext.onboardingSkill !== undefined &&
      (!isPluginRelative(ext.onboardingSkill) ||
        !existsSync(join(root, ext.onboardingSkill)))
    ) {
      err('onboardingSkill must point to an included SKILL.md');
    }
  }

  errors.push(...validateMcp(root));
  errors.push(...validateSkills(root));
  return errors;
}

function validateInterface(root: string, i: unknown): string[] {
  if (!i || typeof i !== 'object') return ['interface is required'];
  const errors: string[] = [];
  const err = (m: string) => errors.push(m);
  const f = i as Record<string, unknown>;

  const text: Array<[string, number]> = [
    ['displayName', LIMITS.displayNameMax],
    ['shortDescription', LIMITS.shortDescriptionMax],
    ['longDescription', LIMITS.longDescriptionMax],
    ['developerName', LIMITS.developerNameMax],
    ['category', LIMITS.developerNameMax],
  ];
  for (const [key, max] of text) {
    const v = f[key];
    if (typeof v !== 'string' || v.trim() === '') {
      err(`interface.${key} is required`);
    } else if (v.length > max) {
      err(`interface.${key} is ${v.length} chars; limit ${max}`);
    }
  }

  // All four listing URLs are required for MCP review. [SUB]
  for (const key of [
    'websiteURL',
    'supportURL',
    'privacyPolicyURL',
    'termsOfServiceURL',
  ]) {
    const v = f[key];
    if (!isHttpsUrl(v) || v.length > LIMITS.urlMax) {
      err(`interface.${key} must be an https URL (≤${LIMITS.urlMax} chars)`);
    }
  }

  const caps = f.capabilities;
  if (caps !== undefined) {
    if (!Array.isArray(caps) || caps.length > LIMITS.capabilitiesMax) {
      err(
        `interface.capabilities must be an array of ≤${LIMITS.capabilitiesMax}`,
      );
    } else {
      for (const c of caps) {
        if (
          typeof c !== 'string' ||
          !c ||
          c.length > LIMITS.capabilityLengthMax
        ) {
          err(`interface.capabilities entry ${JSON.stringify(c)} is invalid`);
        }
      }
    }
  }

  const raw = f.defaultPrompt;
  const prompts: unknown[] =
    raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
  if (prompts.length > LIMITS.defaultPromptMax) {
    err(
      `interface.defaultPrompt has more than ${LIMITS.defaultPromptMax} entries`,
    );
  }
  if (new Set(prompts).size !== prompts.length) {
    err('interface.defaultPrompt entries must be unique');
  }
  for (const p of prompts) {
    if (typeof p !== 'string' || p.trim() === '') {
      err('interface.defaultPrompt entries must be non-empty strings');
    } else if (p.length > LIMITS.defaultPromptLengthMax) {
      err(
        `interface.defaultPrompt "${p}" is ${p.length} chars; limit ${LIMITS.defaultPromptLengthMax}`,
      );
    } else if (/(^|\s)@\w/.test(p)) {
      err(`interface.defaultPrompt "${p}" must not contain @mentions`);
    }
  }

  const colors: Array<[string, string]> = [
    ['brandColor', '#FFFFFF'],
    ['brandColorDark', '#212121'],
  ];
  for (const [key, background] of colors) {
    const c = f[key];
    if (c === undefined) continue;
    if (typeof c !== 'string' || !HEX_COLOR_RE.test(c)) {
      err(`interface.${key} must be #RRGGBB`);
    } else if (contrastRatio(c, background) < LIMITS.brandContrastMin) {
      err(`interface.${key} ${c} needs ≥2:1 contrast against ${background}`);
    }
  }

  // Icons: logo and composerIcon are required for Codex distribution. [SUB]
  for (const key of ['logo', 'composerIcon', 'logoDark', 'composerIconDark']) {
    const p = f[key];
    if (p === undefined) {
      if (key === 'logo' || key === 'composerIcon') {
        err(`interface.${key} is required`);
      }
      continue;
    }
    if (!isPluginRelative(p)) {
      err(`interface.${key} must be a "./"-relative path inside the plugin`);
      continue;
    }
    const path = join(root, p);
    if (!existsSync(path)) {
      err(`interface.${key} ${p} does not exist`);
      continue;
    }
    if (!ICON_EXTENSIONS.includes(extname(p).toLowerCase())) {
      err(`interface.${key} ${p} must be PNG or SVG`);
    }
    if (statSync(path).size > LIMITS.iconBytesMax) {
      err(`interface.${key} ${p} exceeds 5 MiB`);
    }
    const size = imageSize(path);
    if (!size) {
      err(`interface.${key} ${p}: could not read dimensions`);
    } else if (
      size.width !== size.height ||
      size.width < LIMITS.iconPxMin ||
      // The upper bound applies to raster images only. [SUB]
      (extname(p).toLowerCase() !== '.svg' && size.width > LIMITS.iconPxMax)
    ) {
      err(
        `interface.${key} ${p} is ${size.width}x${size.height}; must be square, ${LIMITS.iconPxMin}-${LIMITS.iconPxMax}px`,
      );
    }
  }
  return errors;
}

/** Initial MCP review needs exactly 5 positive and 3 negative cases. [SUB] */
function validateReview(ext: OpenAIExtension): string[] {
  const errors: string[] = [];
  const cases = ext.review?.test_cases;
  const pos = cases?.positive ?? [];
  const neg = cases?.negative ?? [];
  if (pos.length !== LIMITS.positiveTestCases) {
    errors.push(
      `review.test_cases.positive has ${pos.length}; MCP review needs exactly ${LIMITS.positiveTestCases}`,
    );
  }
  if (neg.length !== LIMITS.negativeTestCases) {
    errors.push(
      `review.test_cases.negative has ${neg.length}; MCP review needs exactly ${LIMITS.negativeTestCases}`,
    );
  }
  const required: Array<[TestCase[], string, Array<keyof TestCase>]> = [
    [
      pos,
      'positive',
      ['description', 'prompt', 'tools_triggered', 'expected_behavior'],
    ],
    [neg, 'negative', ['description', 'prompt']],
  ];
  for (const [list, kind, keys] of required) {
    list.forEach((c, idx) => {
      for (const k of keys) {
        if (!c[k])
          errors.push(`review.test_cases.${kind}[${idx}].${k} is required`);
      }
    });
  }
  const prompts = [...pos, ...neg].map((c) => c.prompt);
  if (new Set(prompts).size !== prompts.length) {
    errors.push('review.test_cases prompts must be unique');
  }
  if (!ext.publication?.release_notes) {
    errors.push('publication.release_notes is required');
  }
  return errors;
}

function validateMcp(root: string): string[] {
  const path = join(root, MCP_CONFIG);
  if (!existsSync(path)) return [`${MCP_CONFIG} not found`];
  let mcp: McpConfig;
  try {
    mcp = readJson<McpConfig>(path);
  } catch (e) {
    return [`${MCP_CONFIG} is not valid JSON: ${String(e)}`];
  }
  const errors = schemaErrors(MCP_CONFIG, validateMcpSchema, mcp);
  if (mcp.$schema !== MCP_SCHEMA_URL) {
    errors.push(`${MCP_CONFIG}: $schema must be ${MCP_SCHEMA_URL}`);
  }
  // Scope (issue #211): exactly the Elastic Docs MCP server, unauthenticated,
  // with no headers (public submission rejects non-empty headers). [SUB]
  const expected = {
    [DOCS_MCP.name]: { type: 'streamable-http', url: DOCS_MCP.url },
  };
  if (JSON.stringify(mcp.mcpServers) !== JSON.stringify(expected)) {
    errors.push(
      `${MCP_CONFIG}: mcpServers must be exactly ${JSON.stringify(expected)} (Elastic Docs MCP only: no Agent Builder MCP, auth or headers)`,
    );
  }
  return errors;
}

function validateSkills(root: string): string[] {
  const base = join(root, 'skills');
  if (!existsSync(base)) return ['skills/ not found'];
  const errors: string[] = [];
  const err = (m: string) => errors.push(m);

  const entries = readdirSync(base, { withFileTypes: true });
  if (entries.length === 0) err('skills/ is empty');
  for (const e of entries) {
    const where = `skills/${e.name}`;
    if (!e.isDirectory()) {
      err(`${where}: only skill directories may live in skills/`);
      continue;
    }
    // Agent Plugins discovers immediate children of skills/ only. [AP]
    const skillMd = join(base, e.name, 'SKILL.md');
    if (!existsSync(skillMd)) {
      err(
        `${where}: missing SKILL.md (skills must be flat: skills/<name>/SKILL.md)`,
      );
      continue;
    }
    let fm: Record<string, unknown>;
    try {
      fm = parseFrontmatter(readFileSync(skillMd, 'utf-8'));
    } catch (ex) {
      err(`${where}/SKILL.md: ${String(ex)}`);
      continue;
    }
    const { name, description, compatibility } = fm;
    if (
      typeof name !== 'string' ||
      !SKILL_NAME_RE.test(name) ||
      name.length > LIMITS.skillNameMax
    ) {
      err(`${where}: name must be kebab-case, ≤${LIMITS.skillNameMax} chars`);
    } else if (name !== e.name) {
      err(`${where}: folder must equal frontmatter name "${name}"`); // [SKL]
    }
    if (typeof description !== 'string' || description.trim() === '') {
      err(`${where}: description is required`);
    } else {
      if (description.length > LIMITS.skillDescriptionMax) {
        err(
          `${where}: description is ${description.length} chars; limit ${LIMITS.skillDescriptionMax}`,
        );
      }
      if (/[<>]/.test(description)) {
        err(`${where}: description must not contain < or >`);
      }
    }
    if (
      compatibility !== undefined &&
      (typeof compatibility !== 'string' ||
        compatibility.length > LIMITS.skillCompatibilityMax)
    ) {
      err(
        `${where}: compatibility must be ≤${LIMITS.skillCompatibilityMax} chars`,
      );
    }
    for (const k of Object.keys(fm)) {
      if (!SKILL_FRONTMATTER_KEYS.includes(k)) {
        err(`${where}: frontmatter key "${k}" is not in the Agent Skills spec`);
      }
    }
  }
  return errors;
}

// ---------------------------------------------------------------------------
// Marketplace validation
// ---------------------------------------------------------------------------

const INSTALLATION_POLICIES = [
  'NOT_AVAILABLE',
  'AVAILABLE',
  'INSTALLED_BY_DEFAULT',
];
const AUTHENTICATION_POLICIES = ['ON_INSTALL', 'ON_USE'];
const MARKETPLACE_NAME_RE = /^[A-Za-z0-9_-]+$/;

/**
 * Validate the repo: the marketplace at the root and every plugin it lists.
 *
 * Each entry is a `git-subdir` source pinned to the plugin's release tag
 * (`v<plugin.json version>`), so `codex plugin marketplace add
 * elastic/codex-plugin` serves the latest release, never unreleased work on
 * main. Plugins live in `plugins/<name>/` because Codex copies a plugin's whole
 * directory into its cache on install; repo tooling must stay outside it.
 */
export function validateRepo(repoRoot: string): string[] {
  const mpPath = join(repoRoot, MARKETPLACE_MANIFEST);
  if (!existsSync(mpPath)) return [`${MARKETPLACE_MANIFEST} not found`];
  let mp: Marketplace;
  try {
    mp = readJson<Marketplace>(mpPath);
  } catch (e) {
    return [`${MARKETPLACE_MANIFEST} is not valid JSON: ${String(e)}`];
  }
  const errors: string[] = [];
  const err = (m: string) => errors.push(m);

  if (typeof mp.name !== 'string' || !MARKETPLACE_NAME_RE.test(mp.name)) {
    err(
      'marketplace.json: name may contain only ASCII letters, digits, _ and -',
    );
  }
  if (!mp.interface?.displayName) {
    err('marketplace.json: interface.displayName is required');
  }
  if (!Array.isArray(mp.plugins) || mp.plugins.length === 0) {
    err('marketplace.json: plugins must list at least one plugin');
    return errors;
  }

  for (const entry of mp.plugins) {
    const where = `marketplace.json plugin "${entry.name}"`;
    const pluginPath = `plugins/${entry.name}`;
    const pluginRoot = join(repoRoot, pluginPath);
    const manifestPath = join(pluginRoot, PLUGIN_MANIFEST);
    if (!existsSync(manifestPath)) {
      err(`${where}: ${pluginPath}/${PLUGIN_MANIFEST} not found`);
      continue;
    }
    errors.push(
      ...validatePlugin(pluginRoot).map((e) => `${pluginPath}: ${e}`),
    );
    let m: PluginManifest;
    try {
      m = readJson<PluginManifest>(manifestPath);
    } catch {
      continue; // reported by validatePlugin
    }
    if (m.name !== entry.name) {
      err(`${where}: plugin.json name is "${m.name}"`);
    }
    const expectedSource = {
      source: 'git-subdir',
      url: REPO_GIT_URL,
      path: pluginPath,
      ref: `v${m.version}`,
    };
    if (JSON.stringify(entry.source) !== JSON.stringify(expectedSource)) {
      err(
        `${where}: source must be ${JSON.stringify(expectedSource)} (pinned to the release tag for plugin.json version ${m.version})`,
      );
    }
    if (!INSTALLATION_POLICIES.includes(entry.policy?.installation ?? '')) {
      err(
        `${where}: policy.installation must be one of ${INSTALLATION_POLICIES.join(', ')}`,
      );
    }
    if (!AUTHENTICATION_POLICIES.includes(entry.policy?.authentication ?? '')) {
      err(
        `${where}: policy.authentication must be one of ${AUTHENTICATION_POLICIES.join(', ')}`,
      );
    }
    // In Codex the marketplace category overrides the plugin's; keep equal.
    const category = m.extensions?.['com.openai']?.interface?.category;
    if (entry.category !== category) {
      err(`${where}: category must match the plugin's interface.category`);
    }
  }
  return errors;
}
