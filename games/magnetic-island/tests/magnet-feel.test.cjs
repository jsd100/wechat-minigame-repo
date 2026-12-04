const assert = require('node:assert/strict');
const { test } = require('node:test');
const { join } = require('node:path');
const root = process.env.MAGNETIC_TEST_DIR;
const { FEEL, MagnetFeel } = require(join(root, 'runtime/suck/magnet-feel.js'));

test('重物 0.28 秒绷紧，0.28 秒后保持 90%，真实吸附才 snap', () => {
    const f = new MagnetFeel();
    assert.equal(f.attract(6), true);
    assert.equal(f.phase, 'tension');
    f.update(0.14);
    assert.ok(Math.abs(f.tension - 0.5) < 0.05);
    f.update(0.14);
    assert.equal(f.phase, 'hold');
    assert.equal(f.tension, FEEL.HOLD);
    assert.equal(f.snap, 0);
    assert.equal(f.absorb(6), true);
    assert.equal(f.phase, 'snap');
    assert.equal(f.snap, 1);
    f.update(FEEL.SNAP);
    assert.equal(f.phase, 'settle');
    f.update(FEEL.SETTLE);
    assert.equal(f.phase, 'idle');
});

test('中件 0.22 秒、轻件 0.07 秒；轻件不拉长', () => {
    const mid = new MagnetFeel();
    mid.attract(2);
    mid.update(FEEL.MID_TENSION);
    assert.equal(mid.phase, 'hold');
    const light = new MagnetFeel();
    light.attract(0.4);
    light.update(FEEL.LIGHT_TENSION);
    assert.equal(light.phase, 'hold');
});

test('轻件 hold 不保留可读张力，也不拉光丝', () => {
    const f = new MagnetFeel();
    f.attract(0.4);
    f.update(FEEL.LIGHT_TENSION);
    assert.equal(f.phase, 'hold');
    assert.ok(f.tension <= 0.03, `轻件不应有可读张力，实际 ${f.tension}`);
});

test('提前吸走立即 snap，不补等 0.28 秒', () => {
    const f = new MagnetFeel();
    f.attract(6);
    f.update(0.05);
    assert.equal(f.absorb(6), true);
    assert.equal(f.phase, 'snap');
    assert.equal(f.snap, 1);
});

test('重物绷紧时，轻物不能抢占、不能触发 snap', () => {
    const f = new MagnetFeel();
    f.attract(6);
    assert.equal(f.attract(0.4), false);
    assert.equal(f.mass, 6);
    f.update(FEEL.HEAVY_TENSION);
    assert.equal(f.phase, 'hold');
    assert.equal(f.absorb(0.4), false);
    assert.equal(f.phase, 'hold');
});

test('reset 回到 idle，之后可重新开始', () => {
    const f = new MagnetFeel();
    f.attract(6);
    f.update(0.1);
    f.reset();
    assert.equal(f.phase, 'idle');
    assert.equal(f.tension, 0);
    assert.equal(f.attract(0.4), true);
});
