# AGENTS.md

Guidance for AI coding agents working in this repository. `CLAUDE.md` is a one-line file that imports this one (`@AGENTS.md`), not a symlink.

## What this repo is

Elastic's agent plugin (`elastic/agent-plugin`): Elastic agent skills and the Elastic MCP service
(`mcp.elastic.co`), packaged in the open Agent Plugins 1.0 format. The repository root is the
plugin root.
Published in the OpenAI plugin directory for ChatGPT and Codex, where the OpenAI submission ZIP is
uploaded. Publishing and releasing are independent, and what is live in the directory may not
match any release. Antigravity is validated with the Antigravity release ZIP. Other Agent Plugins
clients (Copilot CLI, Kiro, VS Code) read the same format but are not validated; don't document an
install path for one until it is, and never point one at `main` (releases are the `stable` branch and the release ZIP).
See [README.md](./README.md) for the full picture.

## Key constraints

- **Do not edit files under `skills/`.** They are synced (already flattened to `skills/<name>/`)
  from `elastic/agent-skills`, and the next sync overwrites local edits. Fix skills upstream. There
  is no build step; the committed tree is the shipped tree.
- **Do not bump `version` in `plugin.json` by hand.** The Release workflow owns it.
- **Exactly one MCP server ships:** the Elastic MCP service
  (`elastic`, `https://mcp.elastic.co/mcp`, OAuth 2.1).
  Clients discover the OAuth authorization server from the service's 401 challenge, so its entry is
  a URL only. Never add the Agent Builder MCP server, credentials, client IDs, headers, apps
  (`.app.json`) or hooks. The package invariant tests pin `mcp.json` to that server
  and reject `.app.json` and hooks files at the root; apps and hooks block directory submission.
- **The plugin package is exactly `plugin.json`, `mcp.json`, `assets/`, `skills/`,
  `LICENSE`, `NOTICE.txt`** (`PLUGIN_FILES` in `scripts/package-plugin.sh`). Anything else at the root
  is repo tooling and must not be needed at runtime. Marketplace-specific changes go only into that
  marketplace's ZIP (`--target` in `scripts/package-plugin.sh`).
- **No client-specific manifests** (`.codex-plugin/`, `.claude-plugin/`, `.cursor-plugin/`,
  `.antigravity-plugin/`) in the repo. Antigravity reads `displayName`, `logo` and `suggestedPrompts`
  only at the top level, which the Agent Plugins schema forbids in `plugin.json`, so packaging
  generates `.antigravity-plugin/plugin.json` from `plugin.json` into the Antigravity ZIP only.
  Client settings go under `extensions["<reverse-domain>"]` in `plugin.json`. Packaging adds the
  portal's OAuth extension to `mcp.json` only in the OpenAI submission ZIP. Antigravity does not support
  extensions, which is why it needs the generated `.antigravity-plugin/plugin.json`.
- **This repo is not a marketplace.** The plugin ships through the OpenAI plugin directory (ZIP
  upload) and as a plain Agent Plugins repo; Claude Code installs go through `elastic/agent-skills`.
- **Never run `codex plugin add` or `codex plugin marketplace add` against the real `~/.codex`.**
  Use a throwaway `CODEX_HOME` (see `scripts/codex-smoke-test.sh`).

## Google Antigravity

- **Validate the package, not the repo.** `agy plugin validate .` warns that the root `AGENTS.md`
  is "never loaded" because Antigravity reads rules only from `rules/`. This file is guidance for
  coding agents, not a plugin rule, so don't move it. `agy plugin validate` has no ignore option;
  validate the standard ZIP with the command below.

## Commands

Requires Node.js 24+, `jq`, `zip`, `unzip`, and `diff`. The smoke test also needs the `codex` CLI ≥ 0.147.

```sh
npm install
npm test            # Jest
npm run lint        # ESLint + Prettier + license headers
npm run test:codex  # real Codex loader in a throwaway CODEX_HOME (CODEX=/path/to/codex to override)
npm run package     # standard, OpenAI portal and Antigravity ZIPs in dist/
agy plugin validate "dist/elastic-agent-plugin-$(jq -r .version plugin.json)-antigravity.zip"  # optional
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
  plugin package (`plugin.json`, `mcp.json`, `assets/`, `skills/`), CI adds a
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
  `v{version}`, and attaches both ZIPs to the GitHub Release.
- `release-backport.yml`: after a release lands on `stable`, opens a PR merging it back into `main`.

Submitting the ZIP to the OpenAI plugin directory is a manual step; see
[RELEASING.md](./RELEASING.md).

## Security

- Never commit secrets or tokens. Never bypass git hooks with `--no-verify`.
- Reviewer credentials and similar material are entered in the OpenAI dashboard, never in
  `plugin.json` (the upload rejects `test_credentials` and `reviewer_instructions`).
