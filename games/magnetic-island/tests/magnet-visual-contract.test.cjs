const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const read = (p) => readFileSync(join(__dirname, '../assets/magnetic/runtime/suck', p), 'utf8');

test('磁核网格：构建器与色板齐全', () => {
    const src = read('magnet-geometry.ts');
    for (const name of ['buildAuroraRibbon', 'buildMagnetField', 'buildThreadStrip', 'buildSparkRing']) {
        assert.ok(src.includes(name), `缺少 ${name}`);
    }
    for (const hex of ['#79CEC0', '#1B6565', '#FAE3A2', '#FFFDF4', '#E9B85C']) {
        assert.ok(src.includes(hex), `缺少色值 ${hex}`);
    }
    assert.ok(src.includes('colors: new Float32Array'));
});

test('磁核视觉：节点、材质与形变入口齐全', () => {
    const src = read('magnet-visuals.ts');
    for (const token of ['fieldRoot', "magnet('core')", "magnet('ribbon')", "magnet('field')", 'setCombo', 'burst', 'magnetTension']) {
        assert.ok(src.includes(token), `缺少 ${token}`);
    }
});
