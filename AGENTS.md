# AGENTS.md

Guidance for AI coding agents working in this repository. `CLAUDE.md` is a symlink to this file.

## What this repo is

Elastic's OpenAI Codex plugin (`elastic/codex-plugin`): Elastic agent skills plus the Elastic Docs
MCP server, packaged in the Agent Plugins format for Codex and the OpenAI plugin directory. It is
the Codex counterpart of `elastic/claude-plugin`. See [README.md](./README.md) for the full picture.

## Key constraints

- **Do not edit files under `skills/`.** They are synced from `elastic/agent-skills`, and the next
  sync overwrites local edits. Fix skills upstream.
- **Do not edit `plugins/elastic/skills/`.** `npm run build` generates it from `skills/`. It is
  committed because Codex Git marketplaces serve the repo as-is.
- **Do not bump `version` in `plugins/elastic/plugin.json` or `ref` in
  `.agents/plugins/marketplace.json` by hand.** The Release workflow
  (`scripts/prepare-release.ts`) changes them together; the validator fails if they disagree.
- **Only the Elastic Docs MCP server ships.** Never add the Agent Builder MCP server, auth, headers,
  apps (`.app.json`) or hooks; the validator rejects them, and apps and hooks block directory
  submission.
- **Keep `plugins/elastic/` free of tooling.** Codex copies the whole plugin directory into the
  user's cache on install.
- **Never run `codex plugin add` or `codex plugin marketplace add` against the real `~/.codex`.**
  Use a throwaway `CODEX_HOME` (see `scripts/codex-smoke-test.sh`).

## Commands

Requires Node.js 24+ and `jq`; the smoke test also needs the `codex` CLI ≥ 0.147.

```sh
npm install
npm run build       # skills/ -> plugins/elastic/skills/
npm run validate    # schema + submission limits + skills in sync
npm test            # Jest
npm run lint        # ESLint + Prettier + license headers
npm run test:codex  # real Codex loader in a throwaway CODEX_HOME (CODEX=/path/to/codex to override)
npm run package     # dist/elastic-codex-plugin-<version>.zip
```

## Code style

- TypeScript (ESM, run directly by Node 24 type stripping, so imports use `.ts` extensions) for
  scripts in `scripts/`, Jest tests in `tests/`. Keep Prettier and ESLint clean.
- Source files (JS/TS, workflow YAML, shell) start with the Apache 2.0 header in
  `scripts/license-header.txt` (`npm run lint` checks it; `npm run format` adds it).
- Any new platform or submission rule gets a check in `scripts/plugin-lib.ts` with a source
  comment, plus a test in `tests/plugin.test.ts`.

## Git and GitHub

- Use `gh` for GitHub operations, and push branches to `origin` (no forks).
- Conventional Commit prefixes (`feat:`, `fix:`, `ci:`, `docs:`, `chore:`). The PR title becomes
  the changelog entry; label `skip-changelog` to opt out.
- Changes land on `main` via pull request. Never force-push `main`.

## AI attribution

Mark AI-assisted commits with an `Assisted-by:` trailer (not `Co-Authored-By:`), following the
Linux kernel convention adopted at Elastic:

```
Assisted-by: Claude Code <noreply@anthropic.com>
```

## CI and releases

- `ci.yml`: lint, validate, test, then the Codex smoke test and packaging. It publishes nothing.
- `generate-plugin.yml`: on PRs touching `skills/`, commits the regenerated `plugins/elastic/skills/`.
- `changelog.yml`: commits a changelog entry from the PR title.
- `release.yml`: manual. Bumps the version, marketplace ref and release notes, stamps the
  changelog, and opens a release PR.
- `release-tag.yml`: when the plugin version changes on `main`, re-runs all checks, tags
  `v{version}`, and creates a GitHub Release with `elastic-codex-plugin-{version}.zip`.

Submitting the ZIP to the OpenAI plugin directory is a manual step; see
[RELEASING.md](./RELEASING.md).

## Security

- Never commit secrets or tokens. Never bypass git hooks with `--no-verify`.
- Reviewer credentials and similar material are entered in the OpenAI dashboard, never in
  `plugin.json` (the upload rejects `test_credentials` and `reviewer_instructions`).
