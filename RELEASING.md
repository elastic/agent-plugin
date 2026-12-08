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

**Release blocker.** Resolve the following OpenAI packaging requirements before releasing a
two-server package for directory submission:

- OpenAI allows one connected MCP server per plugin and only imports plugin-level review cases
  from packages with exactly one declared server. The current package declares both servers and
  stores the `elastic` cases in `plugin.json`. The directory listing describes the connected
  `elastic` server. Local installs expose both servers.
- OpenAI requires explicit per-server OAuth metadata for public submissions, including an
  authorization URL, token URL, and supported client mode. Agent Plugins 1.0 does not allow
  per-server extensions in `mcp.json`. The portable package uses OAuth discovery at runtime.

Track the submission work in
[elastic/agentic-interface-program#267](https://github.com/elastic/agentic-interface-program/issues/267).

1. Download the ZIP:

   ```sh
   gh release download v{version} -p '*.zip' -R elastic/agent-plugin
   ```

2. In [platform.openai.com/plugins](https://platform.openai.com/plugins), open the existing Elastic
   plugin (or **Upload new or existing plugin** the first time), choose the verified Elastic
   developer identity, and upload the ZIP.
3. **Metadata & Skills**: wait for the automated checks and resolve any findings. Fix them in this
   repo, cut a new patch release, and upload again. Never edit the ZIP by hand.
4. **MCPs** (first submission, or if the connection breaks): open the connection setup for
   `elastic` at `https://mcp.elastic.co/mcp`. Give the portal's domain verification token to the MCP
   service team to serve as plain text at
   `https://mcp.elastic.co/.well-known/openai-apps-challenge`. Verify the domain in the portal,
   connect the server, and complete Elastic Cloud OAuth sign-in. Wait for the tool scan.
5. **Review details**: use the submission format agreed in #267 to supply the 5 positive and 3
   negative cases from [plugin.json](plugin.json) for `elastic`. Verify that all eight appear in
   the saved review details. Use the portal's secure **Review details** form to provide the
   dedicated account's credentials, login URL, and tenant or project details. Confirm that reviewers
   can sign in without an MFA approval or a one-time code. Replay each case in a fresh chat
   against the fixture below. Add the release notes and demo recording URL, then submit for review.
6. Once approved, select **Publish plugin**.

Notes:

- OpenAI requires the connected server to be declared in the first uploaded ZIP. Contact OpenAI
  support to change the connected server's URL after publication.
- After publication, OpenAI rescans the connected MCP server daily. Tool changes on that server do not
  need a new ZIP. Skill and metadata changes do.

### Reviewer fixture

Give the reviewer account access to an Elasticsearch Serverless project named `OpenAI MCP`.
The account needs to list the project and read index mappings, run ES|QL and Query DSL, and resolve
data stream names. Keep these fixtures stable between reviews.

- `brewed_awakening_products`: map `name` as `text` with a `keyword` multi-field,
  `description` as `text`, `category` and `roast_level` as `keyword`, and `price` as `float`.
  The `coffee-beans` category contains these four products over $20 in descending price order:
  Kona Gold Reserve ($42), Blue Batak Peaberry ($28), Yirgacheffe Bloom ($24.50), and
  Kilimanjaro Sunrise ($21).
- Two products have `roast_level` set to `dark` and include the phrase “dark chocolate” in
  their descriptions: Midnight Velvet Espresso (with molasses and toasted hazelnut) and
  Monsoon Malabar (with pipe tobacco).
- The `logs-webshop.*` pattern resolves to `logs-webshop.access-default` and
  `logs-webshop.debug-default`. Both are data streams.
