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

# Build the standard Agent Plugins ZIP, plus a ZIP for each marketplace given with
# --target (openai, antigravity). Usage: package-plugin.sh [--target <name>]... [output_dir]

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# The plugin package, relative to the repo root.
PLUGIN_FILES=(plugin.json mcp.json assets skills LICENSE NOTICE.txt)

targets=()
output_dir="$ROOT/dist"
while [ $# -gt 0 ]; do
  case "$1" in
    --target)
      targets+=("${2:-}")
      shift 2 || shift
      ;;
    *)
      output_dir=$1
      shift
      ;;
  esac
done

version=$(jq -r '.version' "$ROOT/plugin.json")
package="elastic-agent-plugin-${version}"
mkdir -p "$output_dir"
output_dir=$(cd "$output_dir" && pwd)
work=$(mktemp -d "$output_dir/.package.XXXXXX")
trap 'rm -rf "$work"' EXIT

# -X: no extra file attributes; sorted file list for a stable archive.
(cd "$ROOT" && find "${PLUGIN_FILES[@]}" -type f ! -name '.DS_Store' | LC_ALL=C sort | zip -q -X "$work/$package.zip" -@)

package_openai() {
  # The portal needs explicit OAuth endpoints, so ship the standard ZIP with a modified mcp.json copy.
  # https://developers.openai.com/plugins/deploy/submission#configure-authentication-for-submission
  # Issuer advertised by https://mcp.elastic.co/.well-known/oauth-protected-resource/mcp
  # https://oauth.iam.us-east-1.aws.svc.elastic.cloud/.well-known/oauth-authorization-server/oauth2
  jq '.mcpServers.elastic.extensions["com.openai"].auth = {
    type: "oauth",
    authorizationUrl: "https://oauth.iam.us-east-1.aws.svc.elastic.cloud/oauth2/authorize",
    tokenUrl: "https://oauth.iam.us-east-1.aws.svc.elastic.cloud/oauth2/token",
    client: {mode: "cimd"}
  }' "$ROOT/mcp.json" > "$work/mcp.json"
  touch -r "$ROOT/mcp.json" "$work/mcp.json"
  cp "$work/$package.zip" "$work/$package-openai-submission.zip"
  (cd "$work" && zip -q -X "$package-openai-submission.zip" mcp.json)
}

package_antigravity() {
  # Antigravity reads displayName, logo and suggestedPrompts only from the top level of its own
  # manifest, so ship the standard ZIP with a generated .antigravity-plugin/plugin.json.
  mkdir "$work/.antigravity-plugin"
  jq '. + {
    displayName: .extensions["com.openai"].interface.displayName,
    logo: "assets/elastic-glyph.svg",
    suggestedPrompts: .extensions["com.openai"].interface.defaultPrompt
  }' "$ROOT/plugin.json" > "$work/.antigravity-plugin/plugin.json"
  touch -r "$ROOT/plugin.json" "$work/.antigravity-plugin/plugin.json"
  cp "$work/$package.zip" "$work/$package-antigravity.zip"
  (cd "$work" && zip -q -X "$package-antigravity.zip" .antigravity-plugin/plugin.json)
}

for target in ${targets[@]+"${targets[@]}"}; do
  case "$target" in
    openai) package_openai ;;
    antigravity) package_antigravity ;;
    *)
      echo "Unknown target '$target'; expected openai or antigravity." >&2
      exit 2
      ;;
  esac
done

mv "$work"/*.zip "$output_dir/"
echo "Built $(cd "$output_dir" && ls "$package"*.zip | tr '\n' ' ')in $output_dir"
