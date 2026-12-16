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

# Build the standard Agent Plugins ZIP, plus one ZIP per marketplace target.
#
# Usage: package-plugin.sh [--target openai|antigravity]... [output_dir]
#
#   (always)     elastic-agent-plugin-<version>.zip                    client installs
#   openai       elastic-agent-plugin-<version>-openai-submission.zip  OpenAI portal upload
#   antigravity  elastic-agent-plugin-<version>-antigravity.zip        Antigravity

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# The plugin package, relative to the repo root.
PLUGIN_FILES=(plugin.json mcp.json assets skills LICENSE NOTICE.txt)

targets=()
output_dir="$ROOT/dist"
while [ $# -gt 0 ]; do
  case "$1" in
    --target)
      case "${2:-}" in
        openai | antigravity) targets+=("$2") ;;
        *) echo "Unknown target '${2:-}'; expected openai or antigravity." >&2 && exit 2 ;;
      esac
      shift 2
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
built=("$package.zip")

package_openai() {
  # The portal requires explicit OAuth endpoints even when the server supports discovery.
  # https://developers.openai.com/plugins/deploy/submission#configure-authentication-for-submission
  # Issuer advertised by https://mcp.elastic.co/.well-known/oauth-protected-resource/mcp
  # https://oauth.iam.us-east-1.aws.svc.elastic.cloud/.well-known/oauth-authorization-server/oauth2
  mkdir "$work/openai"
  jq '.mcpServers.elastic.extensions["com.openai"].auth = {
    type: "oauth",
    authorizationUrl: "https://oauth.iam.us-east-1.aws.svc.elastic.cloud/oauth2/authorize",
    tokenUrl: "https://oauth.iam.us-east-1.aws.svc.elastic.cloud/oauth2/token",
    client: {mode: "cimd"}
  }' "$ROOT/mcp.json" > "$work/openai/mcp.json"
  touch -r "$ROOT/mcp.json" "$work/openai/mcp.json"
  cp "$work/$package.zip" "$work/$package-openai-submission.zip"
  (cd "$work/openai" && zip -q -X "$work/$package-openai-submission.zip" mcp.json)
  built+=("$package-openai-submission.zip")
}

package_antigravity() {
  # Antigravity reads displayName, logo and suggestedPrompts from this manifest.
  cp "$work/$package.zip" "$work/$package-antigravity.zip"
  (cd "$ROOT" && zip -q -X "$work/$package-antigravity.zip" .antigravity-plugin/plugin.json)
  built+=("$package-antigravity.zip")
}

for target in ${targets[@]+"${targets[@]}"}; do
  "package_$target"
done

for zip in "${built[@]}"; do
  mv "$work/$zip" "$output_dir/"
done
echo "Built ${built[*]} in $output_dir"
