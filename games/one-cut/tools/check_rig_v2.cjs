#!/usr/bin/env node
/* 0R-B asset + runtime contract check.
 * Run: node games/one-cut/tools/check_rig_v2.cjs
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const assetDir = path.join(root, 'assets/resources/spike/hero/rig_v2');
const controller = path.join(root, 'assets/scripts/spike/SpikeController.ts');

const expected = {
  head_hat: [480, 360],
  torso: [300, 560],
  arm_front: [220, 360],
  arm_back: [220, 360],
  skirt_front: [240, 320],
  skirt_back: [240, 320],
  blade: [64, 680],
  foot_l: [80, 60],
  foot_r: [80, 60],
};
const nodes = ['Hips', 'SkirtBack', 'Torso', 'SkirtFront', 'ArmBack', 'Head', 'ArmFront', 'Blade'];
let failed = false;
const fail = (m) => { failed = true; console.error('FAIL', m); };

for (const [name, [w, h]] of Object.entries(expected)) {
  const p = path.join(assetDir, name + '.png');
  if (!fs.existsSync(p)) { fail(`missing ${name}.png`); continue; }
  let info;
  try {
    const raw = execFileSync('python3', ['-c', `from PIL import Image; im=Image.open(${JSON.stringify(p)}); print(im.size[0], im.size[1], im.getchannel("A").getbbox() is not None)`], { encoding: 'utf8' }).trim().split(/\s+/);
    info = [Number(raw[0]), Number(raw[1]), raw[2] === 'True'];
  } catch (e) {
    fail(`${name}.png unreadable: ${e.message}`);
    continue;
  }
  if (info[0] !== w || info[1] !== h) fail(`${name} is ${info[0]}x${info[1]}, expected ${w}x${h}`);
  if (!info[2]) fail(`${name} has empty alpha bbox`);
  console.log(name, `${info[0]}x${info[1]}`, info[2] ? 'alpha-ok' : 'ALPHA-EMPTY');
}

const src = fs.readFileSync(controller, 'utf8');
const tree = src.match(/this\.rigParts\s*=\s*\[([\s\S]*?)\];/);
if (!tree) fail('rigParts assignment not found');
else {
  const found = [...tree[1].matchAll(/this\.rig(\w+)/g)].map((m) => m[1]);
  const normalized = found.map((n) => n === 'Hips' ? 'Hips' : n);
  console.log('runtime nodes:', normalized.join(', '));
  if (JSON.stringify(normalized) !== JSON.stringify(nodes)) fail(`runtime nodes mismatch: ${normalized.join(',')}`);
}
for (const old of ['LegL', 'LegR', 'Hat', 'ArmL', 'ArmR', 'Sword']) {
  if (new RegExp(`this\\.rig${old}\\b`).test(src)) fail(`old node still referenced: rig${old}`);
}
for (const [name] of Object.entries(expected)) {
  if (!src.includes(`hero/rig_v2/${name}`)) fail(`controller does not load hero/rig_v2/${name}`);
}
if (failed) process.exit(1);
console.log('OK: 9 textures, 8 exact nodes, no legacy LegL/LegR/Hat/ArmL/ArmR/Sword');
