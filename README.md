# Elastic Agent Plugin

Elastic's official agent plugin, packaged in the open
[Agent Plugins 1.0](https://agent-plugins.org/) format. It ships:

- **Elastic agent skills** for Elasticsearch, Kibana, Elastic Observability, Elastic Security and
  Elastic Cloud, synced from [`elastic/agent-skills`](https://github.com/elastic/agent-skills).
- **The Elastic MCP service** (`https://mcp.elastic.co/mcp`) connects to your Elastic Cloud
  Serverless projects. You sign in with OAuth, and it acts with your permissions.

This is the open-format counterpart of
[`elastic/claude-plugin`](https://github.com/elastic/claude-plugin) and
[`elastic/copilot-cowork-plugin`](https://github.com/elastic/copilot-cowork-plugin).

## Status

**Published** in the [OpenAI plugin directory](https://developers.openai.com/codex/plugins) for
ChatGPT and Codex. Skills are namespaced as `elastic:<skill>`, for example
`elastic:elasticsearch-esql`. In the Codex CLI, run `/skills` or type `$` to mention one.

**Antigravity** installs from the release's Antigravity ZIP; see [Install](#antigravity).

**Other Agent Plugins clients** (Copilot CLI, Kiro, VS Code) read the same format,
but installing this plugin in them has not been validated. Install instructions will be added
here per client as each one is.

For Claude Code, use the [`elastic/agent-skills`](https://github.com/elastic/agent-skills)
marketplace; for Cursor, [`elastic/cursor-plugins`](https://github.com/elastic/cursor-plugins).
This repo is not a marketplace.

## Install

You don't need this repository to use the plugin. Install it from the OpenAI plugin directory, or
from the [Antigravity Marketplace](https://antigravity.google/docs/marketplace/), and sign in to Elastic Cloud when prompted.

To confirm either install works, start a new chat and ask, “Use the Elastic plugin to list
accessible Elastic Cloud Serverless projects.”

### ChatGPT

1. In Work mode, open **Plugins** and search for **Elastic**.
2. Select **Install**. This enables the Elastic MCP service.
3. Sign in to Elastic Cloud through OAuth when prompted. The service acts with your account's
   permissions.

### Codex

1. Run `/plugins`.
2. Navigate to **OpenAI Curated** and search for **Elastic**.
3. Install it, then sign in to Elastic Cloud through OAuth when prompted.

Codex CLI needs **0.147.0 or later**.

### Antigravity

1. In the Antigravity app, go to **Marketplace** and search for **Elastic**.
2. Select **Install**. This enables the Elastic MCP service.
3. Run `/plugin`, expand **elastic** under Installed, and choose **Sign in**.

## Test locally in ChatGPT desktop

To test a change before release, install your checkout through a personal marketplace. The
checkout root contains `plugin.json` and `mcp.json` and is ready to use without a build step.

1. Create `~/.agents/plugins/marketplace.json` with this configuration. If you already have a
   personal marketplace, add the Elastic entry to its `plugins` array.

   ```json
   {
     "name": "personal",
     "interface": {
       "displayName": "Personal"
     },
     "plugins": [
       {
         "name": "elastic",
         "source": {
           "source": "local",
           "path": "./path/to/agent-plugin"
         },
         "policy": {
           "installation": "AVAILABLE",
           "authentication": "ON_INSTALL"
         },
         "category": "Developer Tools"
       }
     ]
   }
   ```

   Set `source.path` to your checkout's path relative to your home directory. Keep the `./`
   prefix.

2. Restart the ChatGPT desktop app. In Work mode or Codex, open **Plugins** and select the
   **Personal** marketplace, or the display name from your existing marketplace.
3. Open **Elastic** and select **Install**. The marketplace entry makes the plugin available to
   install. Installing it enables the Elastic MCP service. Sign in to Elastic Cloud through
   OAuth when prompted.
4. Start a new chat and ask, “Use the Elastic plugin to list accessible Elastic Cloud Serverless projects.”
   The Elastic `list_projects` tool returns the projects your signed-in account can access.

For more about marketplace configuration, see
[OpenAI's local plugin setup guide](https://developers.openai.com/plugins/build/plugins#install-a-local-plugin-manually).

## Structure

The repository root is the plugin root.

```
plugin.json              # Agent Plugins 1.0.0 manifest + extensions["com.openai"]
mcp.json                 # Elastic MCP service
assets/                  # logo.png (1024x1024), elastic-glyph.svg (composer icon)
skills/<name>/SKILL.md   # Synced from elastic/agent-skills; do not edit
LICENSE, NOTICE.txt      # Ship with the package
scripts/                 # package, smoke test, license headers
tests/                   # Jest tests
```

Only `plugin.json`, `mcp.json`, `assets/`, `skills/`, `LICENSE` and `NOTICE.txt` are the plugin
package (`PLUGIN_FILES` in `scripts/package-plugin.sh`). That is what the release ZIP
contains, and the Codex smoke test installs from that ZIP; the rest is repo tooling.

### Skills: synced flat

The Agent Plugins format discovers only immediate children of `skills/`. `elastic/agent-skills` keeps
skills as `skills/<category>/<dir>/`; its sync target for this repo flattens them by name on the
way in (the `flatten` copy option in agent-skills' `ci-tools`), so `skills/cloud/onboarding/` lands
here as `skills/cloud-onboarding/`. There is no build step and exactly one copy of each skill.

All synced categories ship. Fix skill content upstream in `elastic/agent-skills`, never here.

### Format

The plugin uses the portable **Agent Plugins** format (`plugin.json` with `$schema`, plus
OpenAI-specific settings under `extensions["com.openai"]`), which OpenAI recommends for directory
submission. The listing metadata and the MCP review test cases live in `plugin.json`, so the OpenAI
dashboard imports them from the uploaded ZIP. Other clients ignore the extension.

## Development

Local development requires Node.js 24+, `jq`, `zip`, `unzip`, and `diff`.
The Codex smoke test also needs the `codex` CLI (≥ 0.147).

```sh
npm install
npm test            # Jest: package invariants and license headers
npm run lint        # ESLint + Prettier + license headers
npm run test:codex  # install into a throwaway CODEX_HOME with the real Codex loader
npm run package     # build the standard, OpenAI portal and Antigravity ZIPs in dist/
```

Codex has no offline plugin validator. `npm run test:codex` builds the ZIP and installs it with the
real Codex CLI (pinned in CI). The test checks that Codex loads every skill and the Elastic MCP service.
`tests/package-invariants.test.ts` is grouped by who imposes the rule: the open format (including
the flat skills layout) and OpenAI's
[submission limits](https://developers.openai.com/plugins/deploy/submission#manifest-fields), which
the loader doesn't enforce. Skill content is linted upstream
in `elastic/agent-skills`, not here.

## Releasing

See [RELEASING.md](https://github.com/elastic/agent-plugin/blob/main/RELEASING.md). For contribution conventions, see
[CONTRIBUTING.md](https://github.com/elastic/agent-plugin/blob/main/CONTRIBUTING.md).

## License

Licensed under the [Apache License, Version 2.0](./LICENSE). See [NOTICE.txt](./NOTICE.txt).
