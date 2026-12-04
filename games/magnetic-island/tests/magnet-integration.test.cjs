const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const src = readFileSync(join(__dirname, '../assets/magnetic/runtime/suck/SuckScene.ts'), 'utf8');

test('SuckScene：进入吸附态打 attract，真实吸走打 absorb', () => {
    assert.match(src, /core\.attract\(it\.mass, it\.pos\.x, it\.pos\.z\)/);
    assert.match(src, /core\.absorb\(it\.mass\)/);
});

test('SuckScene：combo 变化同步给磁核，且不改玩法计时', () => {
    assert.match(src, /core\.setCombo\(this\.combo\)/);
    assert.ok(src.includes('it.mass >= 4) it.beginStruggle()'));
    assert.ok(src.includes('this.core.setFieldRadius(effRadius(this.level_, this.combo))'));
});
