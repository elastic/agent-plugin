# Releasing

Releases are managed through GitHub Actions. Do not edit `version` in
`plugins/elastic/plugin.json` or `ref` in `.agents/plugins/marketplace.json` by hand: the workflow
owns both, and validation fails if they disagree.

## How to release

1. Go to **Actions** → **Release** → **Run workflow**.
2. Enter the target version (e.g. `0.2.0`). It must be a single patch, minor or major bump from the
   current version.
3. The workflow runs `scripts/prepare-release.ts`, which:
   - bumps `plugins/elastic/plugin.json` `version`;
   - points the marketplace entry at `v{version}`;
   - sets `extensions["com.openai"].publication.release_notes` from the changelog's `[Unreleased]`
     entries (the OpenAI dashboard imports this from the ZIP);
   - stamps the changelog.

   It then validates and opens a release PR labeled `skip-changelog`.

4. Review the PR, edit the release notes if needed, and merge it.
5. On merge, **Tag Release** re-runs lint, tests, the Codex smoke test and packaging, then creates
   tag `v{version}` and a GitHub Release carrying `elastic-codex-plugin-{version}.zip`.

Codex marketplace users get the release as soon as the tag exists: the marketplace entry on `main`
already points at it. `codex plugin marketplace upgrade elastic` refreshes it, and Codex also
refreshes Git marketplaces in the background at startup.

## Versioning

[Semver](https://semver.org/). The current version is `0.0.0` (never released), so the first
release is `0.1.0`.

- **Patch**: skill content fixes, docs, CI.
- **Minor**: skills added or removed, listing or metadata changes.
- **Major**: breaking changes to how the plugin is installed or named.

Tags use the `v{version}` format (e.g. `v0.1.0`).

## Changelog

The release workflow inserts `## [{version}] - {date}` immediately below `## [Unreleased]`. The
`[Unreleased]` heading stays; the entries accumulated under it become the new version's section.

## Submitting to the OpenAI plugin directory (manual)

Needs an OpenAI platform account in Elastic's verified organization, with the owner role or
**Apps Management Write**. See
[Upload and submit your plugin](https://developers.openai.com/plugins/deploy/submission).

1. Download the ZIP:

   ```sh
   gh release download v{version} -p '*.zip' -R elastic/codex-plugin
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
5. **Review details**: the 5 positive and 3 negative test cases and the release notes are imported
   from the ZIP. Add the demo recording URL if it isn't in `plugin.json`, then submit for review.
6. Once approved, select **Publish plugin**.

Notes:

- The MCP server cannot be added later to a plugin first published as skills-only, and its URL
  can't be changed without contacting OpenAI support.
- After publication, OpenAI rescans the docs MCP server daily. Tool changes on that server do not
  need a new ZIP. Skill and metadata changes do.
