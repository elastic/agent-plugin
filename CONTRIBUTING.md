# Contributing to the Elastic Agent Plugin

Thank you for your interest in contributing! This guide covers the conventions and workflows you
need to know.

## What lives where

| Content                    | Authored in                                                                                                                                                  | Notes                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Skills (`skills/<name>/`)  | [`elastic/agent-skills-sandbox`](https://github.com/elastic/agent-skills-sandbox) → [`elastic/agent-skills`](https://github.com/elastic/agent-skills) → here | Synced automatically, flattened by name. **Do not edit.** |
| Plugin manifest and assets | This repo (`plugin.json`, `mcp.json`, `mcp_config.json`, `assets/`)                                                                                          | `version` is set by the release workflow.                 |
| Tooling                    | This repo (`scripts/`, `tests/`, `.github/`)                                                                                                                 | Authored directly.                                        |

## Getting started

```sh
git clone git@github.com:elastic/agent-plugin.git
cd agent-plugin
npm install

# Same checks as CI
npm run lint
npm test
npm run test:codex   # needs the codex CLI >= 0.147
```

## Making changes

1. Create a branch from `main` on `origin`.
2. Make your changes.
3. Ensure `npm run lint` and `npm test` pass.
4. Open a PR against `main`.

## Changelog

The changelog follows the [Keep a Changelog](https://keepachangelog.com/) format. For PRs that
change the plugin package (`plugin.json`, `mcp.json`, `mcp_config.json`, `assets/`, `skills/`), CI
generates an entry from the PR title into the `[Unreleased]` section (once: edit `CHANGELOG.md` by
hand if the title changes afterwards); PRs that only touch tooling, workflows or docs get none. Add
the `skip-changelog` label if a plugin change doesn't warrant an entry. Adding the
label _after_ a changelog commit was generated reverts that commit.

## Commit messages

Use `Assisted-by:` trailers for AI-assisted commits, following the Linux kernel convention adopted
at Elastic:

```
feat: add starter prompt for ES|QL

Assisted-by: Claude Code <noreply@anthropic.com>
```

## Skills

Skills are **not authored in this repo**:

1. Draft in [`elastic/agent-skills-sandbox`](https://github.com/elastic/agent-skills-sandbox).
2. Promote to [`elastic/agent-skills`](https://github.com/elastic/agent-skills) once reviewed.
3. On each `agent-skills` release, the `agent-plugin` sync target opens a PR here that replaces
   `skills/`, flattening `skills/<category>/<dir>/` to `skills/<name>/` on the way.

If you find a bug in a skill, file it upstream in
[`elastic/agent-skills`](https://github.com/elastic/agent-skills).
