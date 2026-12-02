// 手势到 Action 的翻译（纯函数）：LevelController 把 InputRouter 的手势交给这里判定合法性。
// 非法手势返回 null（调用方忽略），不抛错；合法手势返回可直接 applyAction 的 Action。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const outDir = process.env.MAGNETIC_TEST_DIR;
if (!outDir) throw new Error('MAGNETIC_TEST_DIR 未设置，请通过 tools/test-rules.cjs 运行');
const { gestureToAction, activationAllowed } = require(path.join(outDir, 'core/controller-map.js'));
const { createAssembly, detach, attach } = require(path.join(outDir, 'core/assembly.js'));
const { attract, repel } = require(path.join(outDir, 'core/magnet.js'));
const { level1, level2 } = require(path.join(outDir, 'levels/index.js'));

/** 第 1 关：拆两根梁，只把 partId 吸引到手中（单件携带，避免集群规则干扰）。 */
function carriedBeam(partId) {
    let s = createAssembly(level1);
    s = detach(s, 'mount-b1');
    s = detach(s, 'mount-b2');
    s = attract(s, [partId]);
    return s;
}

test('排斥模式点非 attractable 零件 → null', () => {
    let s = createAssembly(level1);
    // attached 零件不可排斥
    assert.equal(gestureToAction({ kind: 'tap-part', partId: 'b1', mode: 'repel' }, s), null);
    s = detach(s, 'mount-b1');
    s = repel(s, 'b1');
    // 已排斥零件不可再排斥
    assert.equal(gestureToAction({ kind: 'tap-part', partId: 'b1', mode: 'repel' }, s), null);
});

test('排斥模式点 attractable 或 carried 零件 → repel Action', () => {
    let s = createAssembly(level1);
    s = detach(s, 'mount-b1');
    assert.deepEqual(gestureToAction({ kind: 'tap-part', partId: 'b1', mode: 'repel' }, s), { type: 'repel', partId: 'b1' });
    s = attract(s, ['b1']);
    assert.deepEqual(gestureToAction({ kind: 'tap-part', partId: 'b1', mode: 'repel' }, s), { type: 'repel', partId: 'b1' });
});

test('吸引模式点零件不产生 Action（拖动才取件）', () => {
    const s = carriedBeam('b1');
    assert.equal(gestureToAction({ kind: 'tap-part', partId: 'b1', mode: 'attract' }, s), null);
});

test('拖 carried 零件到占用接口 → null', () => {
    let s = carriedBeam('b1');
    s = attach(s, 'b1', 'deck1');
    s = attract(s, ['b2']);
    const action = gestureToAction({ kind: 'drop-part', partId: 'b2', socketId: 'deck1' }, s);
    assert.equal(action, null);
});

test('拖 carried 零件到合法接口 → attach Action', () => {
    const s = carriedBeam('b2');
    assert.deepEqual(gestureToAction({ kind: 'drop-part', partId: 'b2', socketId: 'deck2' }, s), { type: 'attach', partId: 'b2', socketId: 'deck2' });
});

test('集群携带（多个 carried）时不可装入 → null', () => {
    let s = createAssembly(level2);
    s = detach(s, 'seam');
    s = attract(s, ['j1', 'j2', 'gear']);
    assert.equal(gestureToAction({ kind: 'drop-part', partId: 'gear', socketId: 'relay' }, s), null);
});

test('非 carried 零件拖到接口 → null', () => {
    let s = createAssembly(level1);
    s = detach(s, 'mount-b1');
    assert.equal(gestureToAction({ kind: 'drop-part', partId: 'b1', socketId: 'deck1' }, s), null);
});

test('松手未落在接口上（socketId=null）→ null，零件保持 carried', () => {
    const s = carriedBeam('b1');
    assert.equal(gestureToAction({ kind: 'drop-part', partId: 'b1', socketId: null }, s), null);
});

test('启动前有 carried 零件仍允许检验；busy 时不允许', () => {
    const s = carriedBeam('b1');
    assert.equal(s.status.b1, 'carried');
    assert.equal(activationAllowed(s), true);
    assert.equal(activationAllowed({ ...s, busy: true }), false);
});
