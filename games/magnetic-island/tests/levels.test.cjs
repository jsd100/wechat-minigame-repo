const assert = require('node:assert/strict');
const { join } = require('node:path');
const { test } = require('node:test');
const root = process.env.MAGNETIC_TEST_DIR;
const { createAssembly, detach, attach, metrics } = require(join(root, 'core/assembly.js'));
const { attract, repel } = require(join(root, 'core/magnet.js'));
const { evaluateStructure, structurePassed } = require(join(root, 'core/structure.js'));
const { validateLevel } = require(join(root, 'core/level-schema.js'));
const { LEVELS, level1, level2, level3 } = require(join(root, 'levels/index.js'));

const act = {
    detach,
    attract: (s, ...ids) => attract(s, ids),
    repel: (s, id) => repel(s, id),
    attach: (s, partId, socketId) => attach(s, partId, socketId),
};
function run(level, script) {
    let state = createAssembly(level);
    for (const [action, ...args] of script) state = act[action](state, ...args);
    return state;
}

test('all three levels pass schema validation and declared minDetach', () => {
    for (const level of LEVELS) assert.deepEqual(validateLevel(level), [], level.id);
    assert.equal(level1.minDetach, 2);
    assert.equal(level2.minDetach, 1);
    assert.equal(level3.minDetach, 2);
    assert.equal(level3.goalMode, 'any');
});

test('level 1: two beams bridge the gap with minimal detaching', () => {
    const state = run(level1, [
        ['detach', 'mount-b1'],
        ['detach', 'mount-b2'],
        ['attract', 'b1'],
        ['attach', 'b1', 'deck1'],
        ['attract', 'b2'],
        ['attach', 'b2', 'deck2'],
    ]);
    const results = evaluateStructure(state);
    assert.ok(structurePassed(results, level1.goalMode || 'all'));
    assert.equal(metrics(state).detachedCount, 2);
});

test('level 1: one beam plus two enamel panels also bridge the gap', () => {
    const state = run(level1, [
        ['detach', 'mount-b1'],
        ['attract', 'b1'],
        ['attach', 'b1', 'deck1'],
        ['detach', 'skin-p1'],
        ['attract', 'p1'],
        ['attach', 'p1', 'deck2'],
        ['detach', 'skin-p2'],
        ['attract', 'p2'],
        ['attach', 'p2', 'deck3'],
    ]);
    assert.ok(structurePassed(evaluateStructure(state), level1.goalMode || 'all'));
    assert.equal(metrics(state).detachedCount, 3); // 解法 A 为 2，代价不同但都能过
});

test('level 2: clean order repels junk first and installs the gear', () => {
    const state = run(level2, [
        ['detach', 'seam'],
        ['repel', 'j1'],
        ['repel', 'j2'],
        ['attract', 'gear'],
        ['attach', 'gear', 'relay'],
    ]);
    assert.ok(structurePassed(evaluateStructure(state), level2.goalMode || 'all'));
    assert.equal(state.history.length, 5);
});

test('level 2: messy order carries a clump, must repel junk before installing', () => {
    let state = run(level2, [['detach', 'seam']]);
    state = attract(state, ['j1', 'j2', 'gear']);
    assert.throws(() => attach(state, 'gear', 'relay'), '集群携带');
    state = repel(state, 'j1');
    state = repel(state, 'j2');
    state = attach(state, 'gear', 'relay');
    assert.ok(structurePassed(evaluateStructure(state), level2.goalMode || 'all'));
});

test('level 2: repelling the gear by mistake is unrecoverable without reset', () => {
    let state = run(level2, [['detach', 'seam'], ['repel', 'gear']]);
    assert.throws(() => attract(state, ['gear']));
    const { reset } = require(join(root, 'core/assembly.js'));
    state = reset(state);
    state = run(state.level, [['detach', 'seam']]);
    assert.ok(attract(state, ['gear']));
});

test('level 3: long bridge solution passes the bridge goal', () => {
    const state = run(level3, [
        ['detach', 'rack-b1'],
        ['attract', 'b1'],
        ['attach', 'b1', 'deck1'],
        ['detach', 'rack-b2'],
        ['attract', 'b2'],
        ['attach', 'b2', 'deck2'],
        ['detach', 'rack-p1'],
        ['attract', 'p1'],
        ['attach', 'p1', 'deck3'],
        ['detach', 'rack-p2'],
        ['attract', 'p2'],
        ['attach', 'p2', 'deck4'],
    ]);
    const results = evaluateStructure(state);
    assert.equal(results.find((r) => r.goalId === 'g-bridge').ok, true);
    assert.ok(structurePassed(results, level3.goalMode));
});

test('level 3: counterweight solution passes with W1 on the far arm, fails near', () => {
    const state = run(level3, [
        ['detach', 'stand-w1'],
        ['detach', 'stand-w1b'],
        ['attract', 'w1'],
        ['attach', 'w1', 'arm-far'],
    ]);
    const results = evaluateStructure(state);
    assert.equal(results.find((r) => r.goalId === 'g-counter').ok, true);
    assert.ok(structurePassed(results, level3.goalMode));
    assert.equal(metrics(state).detachedCount, 2);

    const near = run(level3, [
        ['detach', 'stand-w1'],
        ['detach', 'stand-w1b'],
        ['attract', 'w1'],
        ['attach', 'w1', 'arm-near'],
    ]);
    const nearResults = evaluateStructure(near);
    assert.equal(nearResults.find((r) => r.goalId === 'g-counter').ok, false);
    assert.equal(nearResults.find((r) => r.goalId === 'g-counter').reason, 'torque 2 < required 6');
});
