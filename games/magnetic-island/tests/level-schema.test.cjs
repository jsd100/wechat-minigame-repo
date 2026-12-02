const assert = require('node:assert/strict');
const { join } = require('node:path');
const { test } = require('node:test');
const root = process.env.MAGNETIC_TEST_DIR;
const { validateLevel } = require(join(root, 'core/level-schema.js'));

function fixture(overrides = {}) {
    return {
        id: 'fixture', title: '测试关卡', minDetach: 1,
        parts: [
            { id: 'shell', kind: 'panel', material: 'enamel', mass: 1, shielded: false },
            { id: 'beam', kind: 'beam', material: 'brass', mass: 2, shielded: true },
        ],
        connections: [
            { id: 'c1', a: 'shell', b: 'beam', detachable: true },
        ],
        sockets: [
            { id: 's1', host: 'shell', accepts: ['beam'], distance: 1 },
        ],
        goals: [
            { id: 'g1', type: 'bridge', required: 2, socketIds: ['s1'] },
        ],
        ...overrides,
    };
}

test('connection endpoint referencing a missing part is reported', () => {
    const level = fixture({ connections: [{ id: 'c1', a: 'shell', b: 'ghost', detachable: true }] });
    const errors = validateLevel(level);
    assert.ok(errors.some((e) => e.includes("connection c1: endpoint b 'ghost' not found")), JSON.stringify(errors));
});

test('socket host and goal socket references are collected in one pass', () => {
    const level = fixture({
        sockets: [{ id: 's1', host: 'ghost-host', accepts: ['beam'], distance: 1 }],
        goals: [{ id: 'g1', type: 'bridge', required: 2, socketIds: ['ghost-socket'] }],
    });
    const errors = validateLevel(level);
    assert.ok(errors.some((e) => e.includes('socket s1') && e.includes('ghost-host')), JSON.stringify(errors));
    assert.ok(errors.some((e) => e.includes('goal g1') && e.includes('ghost-socket')), JSON.stringify(errors));
});

test('a connection whose both endpoints stay shielded behind an undetachable cover is unreachable', () => {
    const level = fixture({
        parts: [
            { id: 'cover', kind: 'panel', material: 'enamel', mass: 1, shielded: false },
            { id: 'core-part', kind: 'gear', material: 'brass', mass: 2, shielded: true },
            { id: 'inner-anchor', kind: 'beam', material: 'brass', mass: 2, shielded: true },
        ],
        connections: [
            { id: 'sealed', a: 'cover', b: 'core-part', detachable: false },
            { id: 'trapped', a: 'core-part', b: 'inner-anchor', detachable: true },
        ],
        sockets: [{ id: 's1', host: 'cover', accepts: ['beam'], distance: 1 }],
    });
    const errors = validateLevel(level);
    assert.ok(errors.some((e) => e.includes('trapped') && /unreachable|遮挡/.test(e)), JSON.stringify(errors));
});

test('a well-formed level returns no errors', () => {
    assert.deepEqual(validateLevel(fixture()), []);
});

test('minDetach below one is reported', () => {
    const errors = validateLevel(fixture({ minDetach: 0 }));
    assert.ok(errors.some((e) => e.includes('minDetach')), JSON.stringify(errors));
});
