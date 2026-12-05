const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Cocos runs TypeScript directly. Node needs a tiny transpile hook so the
// pure KillImpact class can be tested without adding a runtime dependency.
require.extensions['.ts'] = (module, filename) => {
  const src = fs.readFileSync(filename, 'utf8');
  const out = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: filename,
  }).outputText;
  module._compile(out, filename);
};

const { KillImpact } = require('../assets/scripts/core/KillImpact.ts');

function test(name, fn) {
  try { fn(); console.log('PASS', name); }
  catch (err) { console.error('FAIL', name, '\n', err.message); process.exitCode = 1; }
}

test('normal kill: 50ms hitstop, 6 shards, no slow-mo', () => {
  const k = new KillImpact();
  const p = k.phaseAt(0, false);
  assert.equal(p.hitstopMs, 50);
  assert.equal(p.shardCount, 6);
  assert.equal(p.inkCount, 10);
  assert.equal(p.slowMo, false);
  assert.equal(p.crack, false);
});

test('perfect kill: 60ms hitstop, slow-mo starts after hitstop', () => {
  const k = new KillImpact();
  assert.equal(k.phaseAt(0, true).hitstopMs, 60);
  assert.equal(k.phaseAt(80, true).slowMo, true);
  assert.equal(k.phaseAt(80, true).shardCount, 8);
  assert.equal(k.phaseAt(80, true).inkCount, 12);
});

test('flash only first 16ms', () => {
  const k = new KillImpact();
  assert.equal(k.phaseAt(0, false).flash, true);
  assert.equal(k.phaseAt(16, false).flash, false);
  assert.equal(k.phaseAt(20, false).flash, false);
});

test('split reaches 1 by 120ms and shards last 200ms', () => {
  const k = new KillImpact();
  assert.equal(k.phaseAt(0, false).split, 0);
  assert.equal(k.phaseAt(120, false).split, 1);
  assert.equal(k.phaseAt(120, false).shardT, 0.6);
});

test('perfect only cracks after 120ms', () => {
  const k = new KillImpact();
  assert.equal(k.phaseAt(100, true).crack, false);
  assert.equal(k.phaseAt(200, true).crack, true);
  assert.equal(k.phaseAt(200, false).crack, false);
});

test('game clock: hitstop is near-frozen, perfect slow-mo is 0.35', () => {
  const k = new KillImpact();
  assert.equal(k.gameScaleAt(0, false), 0.03);
  assert.equal(k.gameScaleAt(80, false), 1);
  assert.equal(k.gameScaleAt(80, true), 0.35);
  assert.equal(k.gameScaleAt(300, true), 1);
});
