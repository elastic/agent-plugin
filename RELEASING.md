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
`main`. ChatGPT and Codex users get a release only after its ZIP is uploaded to, approved in, and published
from the OpenAI plugin directory (below). Not every release needs a submission; batching is fine.

## Versioning

[Semver](https://semver.org/).

- **Patch**: skill content fixes, docs, CI.
- **Minor**: skills added or removed, listing or metadata changes.
- **Major**: breaking changes to how the plugin is installed or named.

Tags use the `v{version}` format (e.g. `v0.1.0`).

## Changelog and release notes

The release workflow inserts `## [{version}] - {date}` immediately below `## [Unreleased]`. The
`[Unreleased]` heading stays; the entries accumulated under it become the new version's section.

`CHANGELOG.md` is the repo's developer-facing history. The user-facing release notes for the
OpenAI listing are written by hand in the dashboard at submission time, summarizing the changelog
since the last submitted version. They are deliberately not stored in `plugin.json`: a value there
would override the dashboard on every upload.

## Submitting to the OpenAI plugin directory (manual)

Needs an OpenAI platform account in Elastic's verified organization, with the owner role or
**Apps Management Write**. See
[Upload and submit your plugin](https://developers.openai.com/plugins/deploy/submission).

1. Download the ZIP:

   ```sh
   gh release download v{version} -p '*.zip' -R elastic/agent-plugin
   ```

2. In [platform.openai.com/plugins](https://platform.openai.com/plugins), open the existing Elastic
   plugin (or **Upload new or existing plugin** the first time), choose the verified Elastic
   developer identity, and upload the ZIP.
3. **Metadata & Skills**: wait for the automated checks and resolve any findings. Fix them in this
   repo, cut a new patch release, and upload again. Never edit the ZIP by hand.
4. **MCPs** (first submission only, or if the connection breaks): connect `elastic-docs`, choose
   no authentication, and complete domain verification. The portal shows a token that must be
   served as plain text at `https://www.elastic.co/.well-known/openai-apps-challenge` (or an
   eligible parent origin). Wait for the tool scan to finish.
5. **Review details**: [review/mcp.json](review/mcp.json) stages the 5 positive and 3 negative
   cases for the `elastic` server and the `OpenAI MCP` sample project. OpenAI's Plugin Creator
   specifies per-server review extensions for multi-server submissions. Agent Plugins 1.0 rejects
   these extensions, and Codex drops the server when they are present, so the release ZIP excludes
   the staged manifest. Confirm how to import the cases before submission. Sign in with the
   reviewer credentials and replay each case in a fresh chat. Write the release notes and add the
   demo recording URL before submitting for review.
6. Once approved, select **Publish plugin**.

Notes:

- The MCP server cannot be added later to a plugin first published as skills-only, and its URL
  can't be changed without contacting OpenAI support.
- After publication, OpenAI rescans the docs MCP server daily. Tool changes on that server do not
  need a new ZIP. Skill and metadata changes do.
