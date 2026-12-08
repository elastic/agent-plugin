# Releasing

Releases are managed through GitHub Actions. Do not edit `version` in `plugin.json` by hand; the
workflow owns it.

`main` is the development branch and `stable` is the release branch: `stable` only ever moves by
merging a release PR, and every commit on it that changes the version is tagged.

```
main ──●──●──●───────────────●── (backport PR merges stable back)
              \             /
   release PR  ●  bump +   /
   (Release)    \ changelog
stable ──────────●──────── tag v{version} + GitHub Release ZIP
```

## How to release

1. Go to **Actions** → **Release** → **Run workflow**.
2. Enter the target version (e.g. `0.2.0`). It must be a single patch, minor or major bump from the
   current version.
3. The workflow branches from `main`, bumps `plugin.json`, stamps the changelog, and opens a
   release PR into `stable` labeled `skip-changelog`. The first run also creates `stable`.
4. Review the release PR and merge it with a **merge commit** (not a squash), so `stable` and
   `main` keep a shared history.
5. On merge, **Tag Release** re-runs lint, tests, packaging and the Codex smoke test, then creates
   tag `v{version}` and a GitHub Release carrying `elastic-agent-plugin-{version}.zip`.
6. **Backport Release to Main** opens a PR from `stable` into `main`. Merge it with a merge commit
   too; until it lands, `main` still shows the previous version.

Merging to `main` never releases anything. A release exists in two forms, the `stable` branch and
the GitHub Release ZIP; install instructions for any client must point at one of those, never at
`main`. Publishing to the OpenAI plugin directory is a separate manual step.

## Versioning

[Semver](https://semver.org/).

- **Patch**: skill content fixes, docs, CI.
- **Minor**: skills added or removed, listing or metadata changes.
- **Major**: breaking changes to how the plugin is installed or named.

Tags use the `v{version}` format (e.g. `v0.1.0`).

## Changelog

The release workflow inserts `## [{version}] - {date}` immediately below `## [Unreleased]`. The
`[Unreleased]` heading stays; the entries accumulated under it become the new version's section.
