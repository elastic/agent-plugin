/*
 * Copyright Elastic Technologies Inc. and/or licensed to Elastic Technologies Inc. under one
 * or more contributor license agreements. See the NOTICE file distributed with
 * this work for additional information regarding copyright
 * ownership. Elastic Technologies Inc. licenses this file to you under
 * the Apache License, Version 2.0 (the "License"); you may
 * not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

/**
 * Static validation of the marketplace and the plugin package, plus a check
 * that the committed plugin skills match a fresh build from skills/.
 * scripts/codex-smoke-test.sh covers the real Codex loader.
 *
 * Usage: node scripts/validate-plugin.ts
 */

import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSkillsInSync } from './build-plugin.ts';
import { PLUGIN_DIR, validateRepo } from './plugin-lib.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const errors = [
  ...validateRepo(root),
  ...checkSkillsInSync(root).map(
    (d) => `${PLUGIN_DIR}/skills is out of date (run npm run build): ${d}`,
  ),
];
if (errors.length > 0) {
  console.error(`Validation failed (${errors.length} problem(s)):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
const count = readdirSync(join(root, PLUGIN_DIR, 'skills')).length;
console.log(`OK: marketplace and ${PLUGIN_DIR} (${count} skills) are valid.`);
