const assert = require('node:assert/strict');
const { test } = require('node:test');
const { join } = require('node:path');
const root = process.env.MAGNETIC_TEST_DIR;
const { VISUAL_PALETTE } = require(join(root, 'core/visual-palette.js'));
const { CAMERA_CONFIG } = require(join(root, 'core/camera-config.js'));
const { HERO_ASSETS, ITEM_VISUAL_SCALE } = require(join(root, 'core/visual-manifest.js'));
const { readFileSync } = require('node:fs');

test('色板：关键角色与参考图一致', () => {
    assert.equal(VISUAL_PALETTE.skyTop, '#9DD2DD');
    assert.equal(VISUAL_PALETTE.skyHorizon, '#EBF1E3');
    assert.equal(VISUAL_PALETTE.grassLit, '#B6CF62');
    assert.equal(VISUAL_PALETTE.rockLit, '#C9A96E');
    assert.equal(VISUAL_PALETTE.tealLit, '#79CEC0');
    assert.equal(VISUAL_PALETTE.fog, '#F5F7EB');
    assert.equal(Object.keys(VISUAL_PALETTE).length, 19);
});

test('相机：在任意角度口径内', () => {
    assert.ok(CAMERA_CONFIG.fovDeg >= 42 && CAMERA_CONFIG.fovDeg <= 45);
    assert.ok(CAMERA_CONFIG.pitchDeg >= 24 && CAMERA_CONFIG.pitchDeg <= 26);
    assert.ok(CAMERA_CONFIG.framingScale >= 1.20 && CAMERA_CONFIG.framingScale <= 1.30);
    assert.ok(CAMERA_CONFIG.islandWidthRatio >= 0.73 && CAMERA_CONFIG.islandWidthRatio <= 0.77);
});

test('英雄件清单：数量、预算、动态标记齐全', () => {
    assert.ok(HERO_ASSETS.length >= 12);
    for (const a of HERO_ASSETS) {
        assert.ok(a.file.endsWith('.glb'), `${a.id} 必须是 glb`);
        assert.ok(a.triBudget[0] <= a.triBudget[1]);
        assert.equal(typeof a.dynamic, 'boolean');
    }
    assert.ok(ITEM_VISUAL_SCALE >= 1.0 && ITEM_VISUAL_SCALE <= 1.6);
});

test('着色器：哑光、顶点色与雾', () => {
    const src = readFileSync(join(__dirname, '../assets/resources/effects/diorama-lit.effect'), 'utf8');
    assert.ok(src.includes('a_color'));
    assert.ok(src.includes('cc_fog') || src.includes('fogColor'));
    for (const banned of ['specular', 'metallic', 'envMap']) {
        assert.ok(!src.includes(banned), `着色器不得包含 ${banned}`);
    }
    // 低模哑光仍是主语言；rim 只允许出现在磁核专用分支里，不能扩散到岛体。
    const coreAt = src.indexOf('#if USE_MAGNET_CORE');
    assert.ok(coreAt >= 0, '缺少磁核高光分支');
    assert.ok(src.indexOf('rim') > coreAt, 'rim 只能存在于 USE_MAGNET_CORE 分支内');
});

test('Blender style kit 与色板一致', () => {
    const src = readFileSync(join(__dirname, '../tools/blender/style_kit.py'), 'utf8');
    const { VISUAL_PALETTE } = require(join(root, 'core/visual-palette.js'));
    for (const hex of Object.values(VISUAL_PALETTE)) {
        assert.ok(src.includes(hex), `style_kit.py 缺少 ${hex}`);
    }
});

test('磁核着色器：additive、极光形变、核高光', () => {
    const src = readFileSync(join(__dirname, '../assets/resources/effects/diorama-lit.effect'), 'utf8');
    assert.ok(src.includes('additive'));
    assert.ok(src.includes('USE_MAGNET_RIBBON'));
    assert.ok(src.includes('USE_MAGNET_WOBBLE'));
    assert.ok(src.includes('USE_MAGNET_CORE'));
    assert.ok(src.includes('USE_VERTEX_ALPHA'));
    assert.ok(src.includes('magnetTension'));
    assert.ok(src.includes('magnetDir'));
    for (const banned of ['specular', 'metallic', 'envMap']) {
        assert.ok(!src.includes(banned), `着色器不得包含 ${banned}`);
    }
});

test('材质库：磁核预设齐全', () => {
    const src = readFileSync(join(__dirname, '../assets/magnetic/runtime/visual/material-lib.ts'), 'utf8');
    for (const kind of ['core', 'shell', 'star', 'seam', 'ribbon', 'field', 'thread', 'spark']) {
        assert.ok(src.includes(`'${kind}'`), `缺少磁核材质 ${kind}`);
    }
});
