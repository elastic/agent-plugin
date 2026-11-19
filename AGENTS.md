# AGENTS.md

Guidance for AI coding agents working in this repository. `CLAUDE.md` is a symlink to this file.

## What this repo is

Elastic's agent plugin (`elastic/agent-plugin`): Elastic agent skills plus the Elastic Docs MCP
server, packaged in the open Agent Plugins 1.0 format. The repository root is the plugin root, so
Agent Plugins clients (Copilot CLI, VS Code, Kiro, Codex marketplaces) install from the
repo URL; ChatGPT and Codex users get it from the OpenAI plugin directory, where it is uploaded as a
ZIP. See [README.md](./README.md) for the full picture.

## Key constraints

- **Do not edit files under `skills/`.** They are synced (already flattened to `skills/<name>/`)
  from `elastic/agent-skills`, and the next sync overwrites local edits. Fix skills upstream. There
  is no build step; the committed tree is the shipped tree.
- **Do not bump `version` in `plugin.json` by hand.** The Release workflow owns it.
- **Only the Elastic Docs MCP server ships.** Never add the Agent Builder MCP server, auth, headers,
  apps (`.app.json`) or hooks. The package invariant tests reject them, and apps and hooks block
  directory submission.
- **The plugin package is exactly `plugin.json`, `mcp.json`, `mcp_config.json`, `assets/`, `skills/`**
  (`scripts/plugin-files.sh`). Anything else at the root is repo tooling and must not be needed at
  runtime.
- **No client-specific manifests** (`.codex-plugin/`, `.claude-plugin/`, `.cursor-plugin/`).
  Client settings go under `extensions["<reverse-domain>"]` in `plugin.json`. The one exception is
  `mcp_config.json`: Google Antigravity reads MCP servers only from that file (`serverUrl` instead of
  `type`/`url`), so it mirrors `mcp.json` and the two must stay in sync.
- **This repo is not a marketplace.** The plugin ships through the OpenAI plugin directory (ZIP
  upload) and as a plain Agent Plugins repo; Claude Code installs go through `elastic/agent-skills`.
- **Never run `codex plugin add` or `codex plugin marketplace add` against the real `~/.codex`.**
  Use a throwaway `CODEX_HOME` (see `scripts/codex-smoke-test.sh`).

## Commands

Requires Node.js 24+ and `jq`; the smoke test also needs the `codex` CLI ≥ 0.147.

```sh
npm install
npm test            # Jest
npm run lint        # ESLint + Prettier + license headers
npm run test:codex  # real Codex loader in a throwaway CODEX_HOME (CODEX=/path/to/codex to override)
npm run package     # dist/elastic-agent-plugin-<version>.zip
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
  plugin package (`plugin.json`, `mcp.json`, `mcp_config.json`, `assets/`, `skills/`), its title
  becomes the changelog entry; label `skip-changelog` to opt out. PRs that only touch tooling,
  workflows or docs get no entry.
- Changes land on `main` via pull request. Never force-push `main`.

## AI attribution

Mark AI-assisted commits with an `Assisted-by:` trailer (not `Co-Authored-By:`), following the
Linux kernel convention adopted at Elastic:

```
Assisted-by: Claude Code <noreply@anthropic.com>
```

## CI and releases

- `ci.yml`: lint, test, then the Codex smoke test and packaging. It publishes nothing.
- `changelog.yml`: commits a changelog entry from the PR title.
- `release.yml`: manual. Bumps the version, stamps the changelog, and opens a release PR.
- `release-tag.yml`: when the plugin version changes on `main`, re-runs all checks, tags
  `v{version}`, and creates a GitHub Release with `elastic-agent-plugin-{version}.zip`.

Submitting the ZIP to the OpenAI plugin directory is a manual step; see
[RELEASING.md](./RELEASING.md).

## Security

- Never commit secrets or tokens. Never bypass git hooks with `--no-verify`.
- Reviewer credentials and similar material are entered in the OpenAI dashboard, never in
  `plugin.json` (the upload rejects `test_credentials` and `reviewer_instructions`).
