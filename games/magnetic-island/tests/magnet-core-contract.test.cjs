const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const src = readFileSync(join(__dirname, '../assets/magnetic/runtime/suck/MagnetCore.ts'), 'utf8');

test('MagnetCore：移动与范围语义原样保留', () => {
    assert.ok(src.includes('CORE_Y = 0.52'));
    assert.ok(src.includes('RING_Y = 0.30'));
    assert.ok(src.includes('maxSpeed = 15.5'));
    assert.ok(src.includes('accel = 120'));
    assert.ok(src.includes('setBlockers('));
    assert.ok(src.includes('setTarget('));
    assert.ok(src.includes('setFieldRadius('));
    assert.ok(src.includes('this.visuals.fieldRoot.setScale'));
    // 出生点必须同时写入 pos 与 target：只写 pos 会让磁核在首帧被 target(0,0) 拖回岛心。
    assert.ok(src.includes('this.target.set(spawn[0], CORE_Y, spawn[1]);'));
});

test('MagnetCore：视觉事件与旧金环拆除', () => {
    for (const token of ['MagnetFeel', 'MagnetVisuals', 'attract(', 'absorb(', 'setCombo(', 'reset(']) {
        assert.ok(src.includes(token), `缺少 ${token}`);
    }
    assert.ok(!src.includes('lib.brass('), '旧黄铜环必须移除');
    assert.ok(!src.includes('makeRing('), '旧 makeRing 必须移除');
});
