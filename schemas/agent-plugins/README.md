# Agent Plugins JSON schemas (vendored)

`1.0.0/plugin.schema.json` and `1.0.0/mcp.schema.json` are unmodified copies of the Agent Plugins
1.0.0 schemas published at `https://agent-plugins.org/schemas/1.0.0/`, from
[`agentplugins/agent-plugins-spec`](https://github.com/agentplugins/agent-plugins-spec)
(`schemas/1.0.0/`).

- License: Apache License 2.0 (see the upstream `LICENSE.md`; the full text is also in this repo's
  root `LICENSE`).
- Copyright: the Agent Plugins Specification contributors.

They are used only by `scripts/plugin-lib.ts` to validate `plugins/elastic/plugin.json` and
`mcp.json`, and are not shipped in the plugin package. Codex currently supports only the 1.0.0
schema, so do not upgrade them until Codex supports a newer one.
