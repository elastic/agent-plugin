#!/usr/bin/env bash
# Copyright Elastic Technologies Inc. and/or licensed to Elastic Technologies Inc. under one
# or more contributor license agreements. See the NOTICE file distributed with
# this work for additional information regarding copyright
# ownership. Elastic Technologies Inc. licenses this file to you under
# the Apache License, Version 2.0 (the "License"); you may
# not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing,
# software distributed under the License is distributed on an
# "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
# KIND, either express or implied.  See the License for the
# specific language governing permissions and limitations
# under the License.

# Build the plugin ZIP (the file uploaded to the OpenAI plugin directory),
# install it into a throwaway CODEX_HOME, and assert that the real Codex loader
# sees exactly what we ship:
#   - every skills/*/SKILL.md, namespaced as <plugin>:<name>
#   - the elastic-docs and elastic MCP servers, and no other MCP server
# Codex installs local plugins only through a marketplace, so the ZIP is
# unpacked into a temporary one that exists just for this test.
# Needs the `codex` CLI (>= 0.147; set CODEX to use another binary) and jq.
# Needs no OpenAI credentials: it renders the prompt (`codex debug
# prompt-input`) and never calls a model.

set -euo pipefail
export LC_ALL=C

codex() { command "${CODEX:-codex}" "$@"; }

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MANIFEST="$ROOT/plugin.json"

plugin=$(jq -r '.name' "$MANIFEST")
version=$(jq -r '.version' "$MANIFEST")
marketplace=elastic-smoke-test

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export CODEX_HOME="$work/codex-home"
mkdir -p "$CODEX_HOME"

echo "$(codex --version 2>/dev/null || echo 'codex ?')"
mp="$work/marketplace"
PLUGIN_DIR="$mp/plugins/$plugin"
mkdir -p "$mp/.agents/plugins" "$PLUGIN_DIR"
bash "$ROOT/scripts/package-plugin.sh"
unzip -q "$ROOT/dist/elastic-agent-plugin-${version}.zip" -d "$PLUGIN_DIR"
jq -n --arg p "$plugin" --arg m "$marketplace" '{
  name: $m,
  interface: {displayName: "Smoke test"},
  plugins: [{
    name: $p,
    source: {source: "local", path: "./plugins/\($p)"},
    policy: {installation: "AVAILABLE", authentication: "ON_INSTALL"},
    category: "Developer Tools"
  }]
}' >"$mp/.agents/plugins/marketplace.json"

echo "Installing ${plugin}@${marketplace} v${version} from the ZIP"
codex plugin marketplace add "$mp" >/dev/null
codex plugin add "${plugin}@${marketplace}" >/dev/null

fail=0

# --- installed plugin --------------------------------------------------------
installed=$(codex plugin list --json | jq -r --arg id "${plugin}@${marketplace}" \
  '.installed[] | select(.pluginId == $id) | "\(.version) \(.enabled)"')
if [ "$installed" != "${version} true" ]; then
  echo "FAIL: expected ${plugin}@${marketplace} ${version} installed and enabled, got: '${installed}'"
  fail=1
fi

# --- skills ------------------------------------------------------------------
expected=$(find "$ROOT/skills" -mindepth 2 -maxdepth 2 -name SKILL.md -print0 |
  xargs -0 -n1 awk '/^---/{n++; next} n==1 && /^name:/{sub(/^name:[ \t]*/, ""); gsub(/["\x27]/, ""); print; exit}' |
  sed "s/^/${plugin}:/" | sort -u)

# Render prompt from a neutral directory so repo-local AGENTS.md/skills don't leak in.
(cd "$work" && codex debug prompt-input "smoke test") >"$work/prompt.json"
actual=$(grep -oE "${plugin}:[a-z0-9]+(-[a-z0-9]+)*" "$work/prompt.json" | sort -u)

missing=$(comm -23 <(echo "$expected") <(echo "$actual"))
extra=$(comm -13 <(echo "$expected") <(echo "$actual"))
if [ -n "$missing" ]; then
  echo "FAIL: skills not visible to Codex:"
  echo "${missing//$'\n'/$'\n'  }" | sed 's/^/  /'
  fail=1
fi
if [ -n "$extra" ]; then
  echo "FAIL: Codex sees ${plugin}: skills that are not in skills/:"
  echo "$extra" | sed 's/^/  /'
  fail=1
fi
echo "Skills: expected $(echo "$expected" | grep -c .) / visible $(echo "$actual" | grep -c .)"

# --- MCP servers -------------------------------------------------------------
servers=$(codex mcp list --json | jq -r '.[] | "\(.name) \(.transport.type) \(.transport.url) \(.enabled)"' | sort)
want="elastic streamable_http https://mcp.elastic.co/mcp true
elastic-docs streamable_http https://www.elastic.co/docs/_mcp/ true"
if [ "$servers" != "$want" ]; then
  echo "FAIL: MCP servers differ."
  echo "  expected: $want"
  echo "  actual:   ${servers//$'\n'/$'\n'            }"
  fail=1
else
  echo "MCP: $servers"
fi

if [ "$fail" -ne 0 ]; then
  echo "Codex smoke test FAILED"
  exit 1
fi
echo "Codex smoke test passed"
