// 输入分层契约：零件 > 连接点 > 旋转（Review Focus #1）。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const outDir = process.env.MAGNETIC_TEST_DIR;
if (!outDir) throw new Error('MAGNETIC_TEST_DIR 未设置，请通过 tools/test-rules.cjs 运行');
const { resolveGesture } = require(path.join(outDir, 'core/input-policy.js'));

test('触摸命中零件 → 拖动零件', () => {
    assert.equal(resolveGesture('part'), 'drag-part');
});

test('触摸命中连接点 → 点选拆解', () => {
    assert.equal(resolveGesture('connection'), 'tap-connection');
});

test('触摸未命中 → 旋转相机', () => {
    assert.equal(resolveGesture('none'), 'rotate');
});
