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

# Zip plugins/elastic (plugin.json at the zip root) into
# dist/elastic-codex-plugin-<version>.zip: the file attached to GitHub Releases
# and uploaded to the OpenAI plugin directory. Run `npm run build` first
# (`npm run package` does both).

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PLUGIN_DIR="$ROOT/plugins/elastic"

if [ ! -d "$PLUGIN_DIR/skills" ]; then
  echo "plugins/elastic/skills/ is missing; run npm run build" >&2
  exit 1
fi

version=$(jq -r '.version' "$PLUGIN_DIR/plugin.json")
out="$ROOT/dist/elastic-codex-plugin-${version}.zip"
mkdir -p "$ROOT/dist"
rm -f "$out"

# -X: no extra file attributes; sorted file list for a stable archive.
(cd "$PLUGIN_DIR" && find . -type f ! -name '.DS_Store' | LC_ALL=C sort | zip -q -X "$out" -@)

echo "Packaged $(unzip -Z1 "$out" | wc -l | tr -d ' ') files into ${out#"$ROOT"/}"
