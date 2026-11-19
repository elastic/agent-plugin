# Elastic Agent Plugin

Elastic's official agent plugin, packaged in the open
[Agent Plugins 1.0](https://agent-plugins.org/) format so that any compatible client can install it
from this repository, and published to the
[OpenAI plugin directory](https://developers.openai.com/codex/plugins) for ChatGPT and Codex. It
ships:

- **Elastic agent skills** for Elasticsearch, Kibana, Elastic Observability, Elastic Security and
  Elastic Cloud, synced from [`elastic/agent-skills`](https://github.com/elastic/agent-skills).
- **The Elastic Docs MCP server** (`https://www.elastic.co/docs/_mcp/`): public, read-only, no
  authentication.

It does **not** ship the Agent Builder MCP server. This is the open-format counterpart of
[`elastic/claude-plugin`](https://github.com/elastic/claude-plugin) and
[`elastic/copilot-cowork-plugin`](https://github.com/elastic/copilot-cowork-plugin).

## Install

**ChatGPT and Codex:** install **Elastic** from the plugin directory. Codex CLI needs
**0.147.0 or later** (or a current Codex app); older versions load the skills but silently drop the
MCP server. Skills are namespaced as `elastic:<skill>`, for example `elastic:elasticsearch-esql`.

**Other Agent Plugins clients** install straight from this repository, since `plugin.json` is at
the repository root. The forms below are the ones each client documents; only Codex is exercised by
this repo's CI.

| Client      | How                                                                                      |
| ----------- | ---------------------------------------------------------------------------------------- |
| Antigravity | `git clone https://github.com/elastic/agent-plugin && agy plugin install ./agent-plugin` |
| Copilot CLI | `copilot plugin install elastic/agent-plugin`                                            |
| Kiro        | Powers → Add Custom Power → Import power from GitHub, with the repository URL            |
| VS Code     | Install a plugin from the Git repository URL `https://github.com/elastic/agent-plugin`   |

For Claude Code, use the [`elastic/agent-skills`](https://github.com/elastic/agent-skills)
marketplace; for Cursor, [`elastic/cursor-plugins`](https://github.com/elastic/cursor-plugins).
This repo is not a marketplace.

## Structure

The repository root is the plugin root.

```
plugin.json              # Agent Plugins 1.0.0 manifest + extensions["com.openai"]
mcp.json                 # Elastic Docs MCP server
mcp_config.json          # Same MCP servers as mcp.json, in Google Antigravity's format
assets/                  # logo.png (1024x1024), elastic-glyph.svg (composer icon)
skills/<name>/SKILL.md   # Synced from elastic/agent-skills; do not edit
scripts/                 # package, smoke test, license headers
tests/                   # Jest tests
```

Only `plugin.json`, `mcp.json`, `mcp_config.json`, `assets/` and `skills/` are the plugin package
(`scripts/plugin-files.sh`). That is what the OpenAI ZIP and the Codex smoke test contain; clients
that clone the repository ignore the rest.

### Skills: synced flat

The Agent Plugins format discovers only immediate children of `skills/`, and the Agent Skills spec
requires each folder name to equal the skill's frontmatter `name`. `elastic/agent-skills` keeps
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

Requires Node.js 24+ and `jq`. The Codex smoke test also needs the `codex` CLI (≥ 0.147).

```sh
npm install
npm test            # Jest: package invariants and license headers
npm run lint        # ESLint + Prettier + license headers
npm run test:codex  # install into a throwaway CODEX_HOME with the real Codex loader
npm run package     # dist/elastic-agent-plugin-<version>.zip (the OpenAI upload)
```

Codex has no offline plugin validator. `npm run test:codex` installs the plugin with the real Codex
CLI (pinned in CI) and asserts that every skill and exactly one MCP server are visible.
`tests/package-invariants.test.ts` covers OpenAI's
[submission limits](https://developers.openai.com/plugins/deploy/submission#manifest-fields), which
the loader doesn't enforce, and the flat skills layout.

## Releasing

See [RELEASING.md](./RELEASING.md). For contribution conventions, see
[CONTRIBUTING.md](./CONTRIBUTING.md).

## License

Licensed under the [Apache License, Version 2.0](./LICENSE). See [NOTICE.txt](./NOTICE.txt).
