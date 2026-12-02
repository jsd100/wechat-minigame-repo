const assert = require('node:assert/strict');
const { join } = require('node:path');
const { test } = require('node:test');
const root = process.env.MAGNETIC_TEST_DIR;
const { createAssembly, detach } = require(join(root, 'core/assembly.js'));
const { attract, attractableParts, exposedParts, repel } = require(join(root, 'core/magnet.js'));

// 罩壳结构：盖板(非遮挡)经 c1 连齿轮(shielded)、经 c2 连杂质 J1、经 c3 连杂质 J2。
function fixture() {
    return {
        id: 'mag', title: '磁吸测试', minDetach: 1,
        parts: [
            { id: 'cover', kind: 'panel', material: 'enamel', mass: 1, shielded: false },
            { id: 'gear', kind: 'gear', material: 'brass', mass: 1, shielded: true },
            { id: 'j1', kind: 'panel', material: 'enamel', mass: 1, shielded: false },
            { id: 'j2', kind: 'panel', material: 'enamel', mass: 1, shielded: false },
        ],
        connections: [
            { id: 'c1', a: 'cover', b: 'gear', detachable: true },
            { id: 'c2', a: 'cover', b: 'j1', detachable: true },
            { id: 'c3', a: 'cover', b: 'j2', detachable: true },
        ],
        sockets: [{ id: 'relay', host: 'world', accepts: ['gear'], distance: 0 }],
        goals: [],
    };
}

function freed() {
    let s = createAssembly(fixture());
    s = detach(s, 'c1');
    s = detach(s, 'c2');
    s = detach(s, 'c3');
    return s;
}

test('shielded gear is not exposed until its cover connection is detached', () => {
    const s0 = createAssembly(fixture());
    assert.ok(!exposedParts(s0).includes('gear'));
    const s1 = detach(s0, 'c1');
    assert.ok(exposedParts(s1).includes('gear'));
});

test('attract rejects parts that are not attractable', () => {
    const s = createAssembly(fixture());
    assert.throws(() => attract(s, ['gear']), '未释放');
    assert.throws(() => attract(freed(), ['ghost']), '不存在');
    const carried = attract(freed(), ['gear']);
    assert.throws(() => attract(carried, ['gear']), '已在携带中');
});

test('repel excludes a part from future attraction until reset', () => {
    let s = repel(freed(), 'j1');
    assert.throws(() => attract(s, ['j1']));
    assert.deepEqual(attractableParts(s).sort(), ['cover', 'gear', 'j2']);
});

test('attracting a clump carries all; repelling one returns it to detached', () => {
    let s = attract(freed(), ['gear', 'j1']);
    assert.equal(s.status.gear, 'carried');
    assert.equal(s.status.j1, 'carried');
    s = repel(s, 'j1');
    assert.equal(s.status.j1, 'detached');
    assert.ok(s.repelled.includes('j1'));
    assert.equal(s.status.gear, 'carried');
});

test('busy state blocks attract and repel', () => {
    const s = { ...freed(), busy: true };
    assert.throws(() => attract(s, ['gear']));
    assert.throws(() => repel(s, ['gear']));
});
