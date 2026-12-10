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

# Build the standard Agent Plugins ZIP and the OpenAI portal submission ZIP.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# The plugin package, relative to the repo root.
PLUGIN_FILES=(plugin.json mcp.json assets skills LICENSE NOTICE.txt)

version=$(jq -r '.version' "$ROOT/plugin.json")
package="elastic-agent-plugin-${version}"
mkdir -p "$ROOT/dist"
work=$(mktemp -d "$ROOT/dist/.package.XXXXXX")
trap 'rm -rf "$work"' EXIT

# -X: no extra file attributes; sorted file list for a stable archive.
(cd "$ROOT" && find "${PLUGIN_FILES[@]}" -type f ! -name '.DS_Store' | LC_ALL=C sort | zip -q -X "$work/$package.zip" -@)

# The portal requires explicit OAuth endpoints even when the server supports discovery.
# https://developers.openai.com/plugins/deploy/submission#configure-authentication-for-submission
jq '.mcpServers.elastic.extensions["com.openai"].auth = {
  type: "oauth",
  authorizationUrl: "https://oauth.iam.us-east-1.aws.svc.elastic.cloud/oauth2/authorize",
  tokenUrl: "https://oauth.iam.us-east-1.aws.svc.elastic.cloud/oauth2/token",
  client: {mode: "cimd"}
}' "$ROOT/mcp.json" > "$work/mcp.json"
touch -r "$ROOT/mcp.json" "$work/mcp.json"
cd "$work"
cp "$package.zip" "$package-openai-submission.zip"
zip -q -X "$package-openai-submission.zip" mcp.json
mv "$package.zip" "$package-openai-submission.zip" "$ROOT/dist/"
echo "Built dist/$package.zip and dist/$package-openai-submission.zip"
