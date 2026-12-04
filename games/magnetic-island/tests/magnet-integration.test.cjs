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

test('SuckScene：触摸开始前重新标定屏幕基底，避免高 DPR 把拖动放大', () => {
    const start = src.indexOf('private onTouchStart');
    const end = src.indexOf('private onTouchMove');
    assert.ok(start >= 0 && end > start, '找不到触摸处理函数');
    const body = src.slice(start, end);
    assert.ok(body.includes('this.calibrate()'), 'onTouchStart 必须先重标定，不能沿用关卡创建时的旧尺度');
});
