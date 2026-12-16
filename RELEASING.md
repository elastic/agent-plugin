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
stable ──────────●──────── tag v{version} + GitHub Release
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
   tag `v{version}` and attaches the ZIPs to the GitHub Release.
6. **Backport Release to Main** opens a PR from `stable` into `main`. Merge it with a merge commit
   too; until it lands, `main` still shows the previous version.

For client installs, use the `stable` branch or `elastic-agent-plugin-{version}.zip`.
The `elastic-agent-plugin-{version}-openai-submission.zip` is for manual upload to the OpenAI
portal only. It adds the portal's required OAuth settings to `mcp.json`. The
`elastic-agent-plugin-{version}-antigravity.zip` adds `.antigravity-plugin/plugin.json`, which gives
Antigravity its display name, logo and starter prompts. To build all ZIPs locally, run
`npm run package`; `scripts/package-plugin.sh --target <name>` builds one marketplace's ZIP.

## Publishing is not releasing

Releasing produces a tag on `stable` and a GitHub Release. Publishing is a separate manual step:
uploading the OpenAI submission ZIP to the OpenAI plugin directory and publishing it there once
approved. Neither implies the other, and what is live in the directory may not correspond to any
release. Not every release needs a submission; batching is fine.

## Versioning

[Semver](https://semver.org/).

- **Patch**: skill content fixes, docs, CI.
- **Minor**: skills added or removed, listing or metadata changes.
- **Major**: breaking changes to how the plugin is installed or named.

Tags use the `v{version}` format (e.g. `v0.1.0`).

## Changelog

The release workflow inserts `## [{version}] - {date}` immediately below `## [Unreleased]`. The
`[Unreleased]` heading stays; the entries accumulated under it become the new version's section.
