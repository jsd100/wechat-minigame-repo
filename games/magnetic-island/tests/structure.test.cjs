const assert = require('node:assert/strict');
const { join } = require('node:path');
const { test } = require('node:test');
const root = process.env.MAGNETIC_TEST_DIR;
const { applyAction, attach, createAssembly, detach } = require(join(root, 'core/assembly.js'));
const { MATERIAL_VALUE, evaluateStructure, structurePassed } = require(join(root, 'core/structure.js'));

assert.equal(MATERIAL_VALUE.brass, 2);
assert.equal(MATERIAL_VALUE.enamel, 1);

function bridgeLevel() {
    return {
        id: 'l', title: '桥', minDetach: 1,
        parts: [
            { id: 'shell', kind: 'panel', material: 'enamel', mass: 1, shielded: false },
            { id: 'b1', kind: 'beam', material: 'brass', mass: 2, shielded: false },
            { id: 'b2', kind: 'beam', material: 'brass', mass: 2, shielded: false },
        ],
        connections: [
            { id: 'c1', a: 'shell', b: 'b1', detachable: true },
            { id: 'c2', a: 'shell', b: 'b2', detachable: true },
        ],
        sockets: [
            { id: 'deck1', host: 'world', accepts: ['beam', 'panel'], distance: 1 },
            { id: 'deck2', host: 'world', accepts: ['beam', 'panel'], distance: 1 },
        ],
        goals: [{ id: 'gb', type: 'bridge', required: 4, socketIds: ['deck1', 'deck2'] }],
    };
}

function install(state, partId, socketId) {
    return attach(applyAction(state, { type: 'attract', partIds: [partId] }), partId, socketId);
}

test('bridge: two brass beams meet capacity, one beam plus one panel does not', () => {
    let s = createAssembly(bridgeLevel());
    s = install(s, 'b1', 'deck1');
    s = install(s, 'b2', 'deck2');
    assert.deepEqual(evaluateStructure(s), [{ goalId: 'gb', ok: true }]);

    let weak = detach(createAssembly(bridgeLevel()), 'c1');
    weak = install(weak, 'b1', 'deck1');
    weak = install(weak, 'shell', 'deck2');
    const results = evaluateStructure(weak);
    assert.equal(results[0].ok, false);
    assert.equal(results[0].reason, 'capacity 3 < required 4');
});

function counterLevel() {
    return {
        id: 'c', title: '配重', minDetach: 1,
        parts: [{ id: 'w1', kind: 'weight', material: 'brass', mass: 2, shielded: false }],
        connections: [],
        sockets: [
            { id: 'near', host: 'world', accepts: ['weight'], distance: 1 },
            { id: 'far', host: 'world', accepts: ['weight'], distance: 3 },
        ],
        goals: [{ id: 'gc', type: 'counterweight', required: 6, socketIds: ['near', 'far'] }],
    };
}

test('counterweight: torque meets or misses the required value by placement', () => {
    const okState = install(createAssembly(counterLevel()), 'w1', 'far');
    assert.deepEqual(evaluateStructure(okState), [{ goalId: 'gc', ok: true }]);
    const bad = install(createAssembly(counterLevel()), 'w1', 'near');
    const results = evaluateStructure(bad);
    assert.equal(results[0].ok, false);
    assert.equal(results[0].reason, 'torque 2 < required 6');
});

function powerLevel() {
    return {
        id: 'p', title: '供电', minDetach: 1,
        parts: [{ id: 'gear', kind: 'gear', material: 'brass', mass: 1, shielded: false }],
        connections: [],
        sockets: [
            { id: 'src', host: 'world', accepts: [], distance: 0 },
            { id: 'relay', host: 'world', accepts: ['gear'], distance: 0 },
            { id: 'dst', host: 'world', accepts: [], distance: 0 },
        ],
        goals: [{ id: 'gp', type: 'power', required: 1, socketIds: ['relay'], sourceSocketId: 'src', targetSocketId: 'dst' }],
    };
}

test('power: relay chain occupied conducts, empty relay does not', () => {
    const okState = install(createAssembly(powerLevel()), 'gear', 'relay');
    assert.deepEqual(evaluateStructure(okState), [{ goalId: 'gp', ok: true }]);
    const results = evaluateStructure(createAssembly(powerLevel()));
    assert.equal(results[0].ok, false);
    assert.equal(results[0].reason, 'no conduction path');
});

test('mixed goals evaluate independently and in goal order', () => {
    const level = {
        ...bridgeLevel(),
        goals: [
            { id: 'g1', type: 'bridge', required: 4, socketIds: ['deck1', 'deck2'] },
            { id: 'g2', type: 'counterweight', required: 6, socketIds: ['deck1'] },
            { id: 'g3', type: 'power', required: 1, socketIds: [], sourceSocketId: 'deck1', targetSocketId: 'deck2' },
        ],
    };
    let s = createAssembly(level);
    s = install(s, 'b1', 'deck1');
    s = install(s, 'b2', 'deck2');
    const results = evaluateStructure(s);
    assert.deepEqual(results.map((r) => r.goalId), ['g1', 'g2', 'g3']);
    assert.equal(results[0].ok, true);
    assert.equal(results[1].ok, false);
    assert.equal(results[2].ok, true);
    assert.equal(structurePassed(results, 'all'), false);
    assert.equal(structurePassed(results, 'any'), true);
    assert.equal(structurePassed(results.map((r) => ({ ...r, ok: true })), 'all'), true);
});
