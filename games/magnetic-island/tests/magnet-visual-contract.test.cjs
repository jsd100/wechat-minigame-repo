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

test('磁核实体核：走光照、有镜面高光，极光带在竖直方向起伏', () => {
    const lib = readFileSync(join(__dirname, '../assets/magnetic/runtime/visual/material-lib.ts'), 'utf8');
    assert.ok(lib.includes('magnetCore: true'), '实体核必须启用核高光，不能再用纯 unlit 平涂');
    assert.ok(!lib.includes("diorama.lit('#79CEC0', { transparent: true, unlit: true, ao: false, alpha: 0.90"), '实体核不能继续用浅青 unlit 平涂');

    const geo = read('magnet-geometry.ts');
    assert.ok(geo.includes('waveAmp'), '极光带必须有竖直方向的波动，不能是纯平面圆环');
});

test('磁核着色器：顶点 alpha 可独立控制，核高光有专用分支', () => {
    const fx = readFileSync(join(__dirname, '../assets/resources/effects/diorama-lit.effect'), 'utf8');
    assert.ok(fx.includes('USE_VERTEX_ALPHA'), '魔法阵/极光需要顶点 alpha，不能再靠整块材质 alpha');
    assert.ok(fx.includes('USE_MAGNET_CORE'), '实体核需要专用镜面/边缘高光分支');
});

test('地面魔法阵：断弧之外还有一层完整淡边界', () => {
    const geo = read('magnet-geometry.ts');
    assert.ok(geo.includes('halo'), '地面场缺少完整淡边界，范围读起来会像一圈实线');
});

test('实体核：低模面片球，保留可见切面', () => {
    const geo = read('magnet-geometry.ts');
    const vis = read('magnet-visuals.ts');
    assert.ok(geo.includes('buildFacetedSphere'), '缺少低模面片球构建器');
    assert.ok(vis.includes('buildFacetedSphere'), '磁核主体必须使用低模面片球');
    assert.ok(geo.includes('buildCoreAura'), '缺少磁核柔光层');
    assert.ok(vis.includes('buildCoreAura'), '磁核必须挂独立柔光层');
});
