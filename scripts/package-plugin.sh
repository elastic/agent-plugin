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

# Zip the plugin package (plugin.json at the zip root) into
# dist/elastic-agent-plugin-<version>.zip: the file attached to GitHub
# Releases and uploaded to the OpenAI plugin directory. Only PLUGIN_FILES
# ship; repo tooling stays out.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# The plugin package, relative to the repo root.
PLUGIN_FILES=(plugin.json mcp.json mcp_config.json assets skills LICENSE NOTICE.txt)

version=$(jq -r '.version' "$ROOT/plugin.json")
out="$ROOT/dist/elastic-agent-plugin-${version}.zip"
mkdir -p "$ROOT/dist"
rm -f "$out"

# -X: no extra file attributes; sorted file list for a stable archive.
(cd "$ROOT" && find "${PLUGIN_FILES[@]}" -type f ! -name '.DS_Store' | LC_ALL=C sort | zip -q -X "$out" -@)

echo "Packaged $(unzip -Z1 "$out" | wc -l | tr -d ' ') files into ${out#"$ROOT"/}"
