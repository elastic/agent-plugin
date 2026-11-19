# AGENTS.md

Guidance for AI coding agents working in this repository. `CLAUDE.md` is a symlink to this file.

## What this repo is

Elastic's agent plugin (`elastic/agent-plugin`): Elastic agent skills plus the Elastic Docs MCP
server, packaged in the open Agent Plugins 1.0 format. The repository root is the plugin root.
Nothing is published yet. The first target is ChatGPT and Codex, through the OpenAI plugin
directory, where the release ZIP is uploaded. Other Agent Plugins clients (Antigravity, Copilot CLI,
Kiro, VS Code) read the same format but are not validated; don't document an install path for one
until it is, and never point one at `main` (releases are the `stable` branch and the release ZIP).
See [README.md](./README.md) for the full picture.

## Key constraints

- **Do not edit files under `skills/`.** They are synced (already flattened to `skills/<name>/`)
  from `elastic/agent-skills`, and the next sync overwrites local edits. Fix skills upstream. There
  is no build step; the committed tree is the shipped tree.
- **Do not bump `version` in `plugin.json` by hand.** The Release workflow owns it.
- **Only the Elastic Docs MCP server ships.** Never add the Agent Builder MCP server, auth, headers,
  apps (`.app.json`) or hooks. The package invariant tests pin `mcp.json` to exactly that one
  server and reject `.app.json` and hooks files at the root; apps and hooks block directory
  submission.
- **The plugin package is exactly `plugin.json`, `mcp.json`, `mcp_config.json`, `assets/`,
  `skills/`, `LICENSE`, `NOTICE.txt`** (`PLUGIN_FILES` in `scripts/package-plugin.sh`). Anything else at the root is
  repo tooling and must not be needed at runtime.
- **No client-specific manifests** (`.codex-plugin/`, `.claude-plugin/`, `.cursor-plugin/`).
  Client settings go under `extensions["<reverse-domain>"]` in `plugin.json`. The one exception is
  `mcp_config.json`, for Google Antigravity (see below).
- **This repo is not a marketplace.** The plugin ships through the OpenAI plugin directory (ZIP
  upload) and as a plain Agent Plugins repo; Claude Code installs go through `elastic/agent-skills`.
- **Never run `codex plugin add` or `codex plugin marketplace add` against the real `~/.codex`.**
  Use a throwaway `CODEX_HOME` (see `scripts/codex-smoke-test.sh`).

## Google Antigravity

Antigravity needs one file no other client uses: `mcp_config.json`.

- **Why it exists.** Antigravity reads `mcp.json` only when its server-side
  `enable-agent-plugins-spec` flag is on and `plugin.json` declares the Agent Plugins `$schema`.
  Otherwise it loads MCP servers from `mcp_config.json` at the plugin root, in its own format. Ship
  both until Antigravity reads `mcp.json` for everyone.
- **Keep it in sync with `mcp.json`.** Every MCP change goes into both files: same server keys,
  with each field translated to Antigravity's format (`url` → `serverUrl`; `headers`, `command`,
  `args`, `env` unchanged; `type` left out because Antigravity infers the transport). The
  `mcp_config.json` test in `tests/package-invariants.test.ts` fails on any drift. A new `mcp.json`
  field fails it too until you add it to `ANTIGRAVITY_FIELD_MAP` (it has an Antigravity
  equivalent) or `ANTIGRAVITY_UNMAPPABLE_FIELDS` (it doesn't).
- **No `$schema`, `variables` or `oauth` in `mcp_config.json`.** It mirrors `mcp.json` and nothing
  else; the Elastic Docs server needs no credentials.
- **Validate the package, not the repo.** `agy plugin validate .` warns that the root `AGENTS.md`
  is "never loaded" because Antigravity reads rules only from `rules/`. This file is guidance for
  coding agents, not a plugin rule, so don't move it. `agy plugin validate` has no ignore option;
  validate the packaged ZIP instead, which contains only the plugin files:
  `npm run package && agy plugin validate dist/elastic-agent-plugin-*.zip`.

## Commands

Requires Node.js 24+ and `jq`; the smoke test also needs the `codex` CLI ≥ 0.147.

```sh
npm install
npm test            # Jest
npm run lint        # ESLint + Prettier + license headers
npm run test:codex  # real Codex loader in a throwaway CODEX_HOME (CODEX=/path/to/codex to override)
npm run package     # dist/elastic-agent-plugin-<version>.zip
agy plugin validate dist/elastic-agent-plugin-*.zip  # Antigravity loader check (optional)
```

## Code style

- TypeScript (ESM, run directly by Node 24 type stripping, so imports use `.ts` extensions) for
  scripts in `scripts/`, Jest tests in `tests/`. Keep Prettier and ESLint clean.
- Source files (JS/TS, workflow YAML, shell) start with the Apache 2.0 header in
  `scripts/license-header.txt` (`npm run lint` checks it; `npm run format` adds it).
- Any new platform or submission rule gets a check in `tests/package-invariants.test.ts`, with a
  source comment.

## Git and GitHub

- Use `gh` for GitHub operations, and push branches to `origin` (no forks).
- Conventional Commit prefixes (`feat:`, `fix:`, `ci:`, `docs:`, `chore:`). When a PR touches the
  plugin package (`plugin.json`, `mcp.json`, `mcp_config.json`, `assets/`, `skills/`), CI adds a
  changelog entry from its title, once (edit `CHANGELOG.md` by hand if the title changes later);
  label `skip-changelog` when a package change isn't user-facing. PRs that only touch tooling,
  workflows or docs get no entry.
- Changes land on `main` via pull request. `stable` is the release branch and only moves by merging
  a release PR. Never force-push `main` or `stable`, and never commit to `stable` directly.

## AI attribution

Mark AI-assisted commits with an `Assisted-by:` trailer (not `Co-Authored-By:`), following the
Linux kernel convention adopted at Elastic:

```
Assisted-by: Claude Code <noreply@anthropic.com>
```

## CI and releases

- `ci.yml`: lint, test, then packaging and the Codex smoke test against the built ZIP. It publishes nothing.
- `changelog.yml`: commits a changelog entry from the PR title.
- `release.yml`: manual. Branches from `main`, bumps the version, stamps the changelog, and opens a
  release PR into `stable`.
- `release-tag.yml`: when the plugin version changes on `stable`, re-runs all checks, tags
  `v{version}`, and creates a GitHub Release with `elastic-agent-plugin-{version}.zip`.
- `release-backport.yml`: after a release lands on `stable`, opens a PR merging it back into `main`.

Submitting the ZIP to the OpenAI plugin directory is a manual step; see
[RELEASING.md](./RELEASING.md).

## Security

- Never commit secrets or tokens. Never bypass git hooks with `--no-verify`.
- Reviewer credentials and similar material are entered in the OpenAI dashboard, never in
  `plugin.json` (the upload rejects `test_credentials` and `reviewer_instructions`).
