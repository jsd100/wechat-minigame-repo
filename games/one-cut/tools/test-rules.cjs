#!/usr/bin/env node
/* Minimal Node harness for the one-cut pure-rule tests. */
const fs = require('node:fs');
const path = require('node:path');
const testsDir = path.join(__dirname, '..', 'tests');
const files = fs.existsSync(testsDir)
  ? fs.readdirSync(testsDir).filter((f) => f.endsWith('.test.cjs')).sort()
  : [];
if (!files.length) {
  console.error('no tests found in', testsDir);
  process.exit(1);
}
for (const file of files) require(path.join(testsDir, file));
console.log(`one-cut tests: ${files.length} file(s) loaded`);
