const assert = require('node:assert/strict');
const { join } = require('node:path');
const { test } = require('node:test');
const root = process.env.MAGNETIC_TEST_DIR;
const {
    applyAction, attach, createAssembly, detach, detachableConnections,
    legalSocketsFor, metrics, release, reset, undo,
} = require(join(root, 'core/assembly.js'));

function fixture() {
    return {
        id: 'asm', title: '装配测试', minDetach: 1,
        parts: [
            { id: 'shell', kind: 'panel', material: 'enamel', mass: 1, shielded: false },
            { id: 'b1', kind: 'beam', material: 'brass', mass: 2, shielded: true },
            { id: 'b2', kind: 'beam', material: 'brass', mass: 2, shielded: true },
        ],
        connections: [
            { id: 'c1', a: 'shell', b: 'b1', detachable: true },
            { id: 'c2', a: 'shell', b: 'b2', detachable: true },
        ],
        sockets: [
            { id: 's1', host: 'world', accepts: ['beam'], distance: 1 },
            { id: 's2', host: 'world', accepts: ['beam'], distance: 3 },
            { id: 's3', host: 'world', accepts: ['panel'], distance: 1 },
        ],
        goals: [],
    };
}

test('detach orphans a part and counts the connection', () => {
    const s0 = createAssembly(fixture());
    assert.deepEqual([...detachableConnections(s0)].sort(), ['c1', 'c2']);
    const s1 = detach(s0, 'c1');
    assert.equal(s1.status.b1, 'detached');
    assert.equal(s1.status.shell, 'attached');
    assert.equal(metrics(s1).detachedCount, 1);
    assert.equal(metrics(s1).minDetach, 1);
    assert.equal(s0.status.b1, 'attached', '原状态不可变');
});

test('detach rejects unknown, already-detached and non-detachable connections', () => {
    const s0 = createAssembly(fixture());
    assert.throws(() => detach(s0, 'nope'));
    assert.throws(() => detach(detach(s0, 'c1'), 'c1'));
    const fixed = { ...fixture(), connections: [{ id: 'cx', a: 'shell', b: 'b1', detachable: false }, fixture().connections[1]] };
    assert.throws(() => detach(createAssembly(fixed), 'cx'));
});

test('attach enforces carried status, kind match and free socket', () => {
    let s = detach(createAssembly(fixture()), 'c1');
    s = applyAction(s, { type: 'attract', partIds: ['b1'] });
    assert.equal(s.status.b1, 'carried');
    assert.throws(() => attach(s, 'b1', 's3'), 'kind 不匹配');
    const ok = attach(s, 'b1', 's1');
    assert.equal(ok.status.b1, 'installed');
    assert.deepEqual(ok.installed, [{ partId: 'b1', socketId: 's1' }]);
    let s2 = detach(ok, 'c2');
    s2 = applyAction(s2, { type: 'attract', partIds: ['b2'] });
    assert.throws(() => attach(s2, 'b2', 's1'), '接口已占用');
    let s3 = detach(createAssembly(fixture()), 'c2');
    assert.throws(() => attach(s3, 'b2', 's2'), '未吸引的零件不可装入');
});

test('legalSocketsFor returns multiple legal sockets for the same part', () => {
    const s = createAssembly(fixture());
    const sockets = legalSocketsFor(s, 'b1').map((x) => x.id).sort();
    assert.deepEqual(sockets, ['s1', 's2']);
    const after = attach(applyAction(detach(s, 'c1'), { type: 'attract', partIds: ['b1'] }), 'b1', 's1');
    assert.deepEqual(legalSocketsFor(after, 'b2').map((x) => x.id), ['s2']);
});

test('busy state blocks every action', () => {
    let s = detach(createAssembly(fixture()), 'c1');
    s = applyAction(s, { type: 'attract', partIds: ['b1'] });
    s = { ...s, busy: true };
    assert.throws(() => detach(s, 'c2'));
    assert.throws(() => attach(s, 'b1', 's1'));
    assert.throws(() => applyAction(s, { type: 'attract', partIds: ['b2'] }));
    assert.throws(() => applyAction(s, { type: 'repel', partId: 'b1' }));
});

test('undo replays history back to the initial state', () => {
    let s = createAssembly(fixture());
    s = detach(s, 'c1');
    s = applyAction(s, { type: 'attract', partIds: ['b1'] });
    s = attach(s, 'b1', 's1');
    s = undo(s);
    assert.equal(s.status.b1, 'carried');
    assert.deepEqual(s.installed, []);
    s = undo(s);
    assert.equal(s.status.b1, 'detached');
    s = undo(s);
    assert.equal(s.status.b1, 'attached');
    assert.equal(metrics(s).detachedCount, 0);
    assert.deepEqual(s.history, []);
});

test('reset restores the initial assembly', () => {
    let s = createAssembly(fixture());
    s = detach(s, 'c1');
    s = applyAction(s, { type: 'repel', partId: 'b1' });
    const r = reset(s);
    assert.deepEqual(r, createAssembly(fixture()));
});

test('a part with no connections starts detached', () => {
    const level = { ...fixture(), parts: [...fixture().parts, { id: 'loose', kind: 'panel', material: 'enamel', mass: 1, shielded: false }] };
    assert.equal(createAssembly(level).status.loose, 'detached');
});

test('attach is blocked while other parts are carried (clump must be cleared first)', () => {
    let s = detach(createAssembly(fixture()), 'c1');
    s = detach(s, 'c2');
    s = applyAction(s, { type: 'attract', partIds: ['b1', 'b2'] });
    assert.throws(() => attach(s, 'b1', 's1'), '集群携带');
    s = applyAction(s, { type: 'repel', partId: 'b2' });
    const ok = attach(s, 'b1', 's1');
    assert.equal(ok.status.b1, 'installed');
});

test('release drops a carried part back to detached without a repel mark and is undoable', () => {
    let s = detach(createAssembly(fixture()), 'c1');
    s = release(applyAction(s, { type: 'attract', partIds: ['b1'] }), 'b1');
    assert.equal(s.status.b1, 'detached');
    assert.deepEqual(s.repelled, []);
    assert.throws(() => release(s, 'b1'), '未携带的零件不能释放');
    assert.throws(() => release({ ...s, busy: true, status: { ...s.status, b1: 'carried' } }, 'b1'));
    assert.equal(undo(s).status.b1, 'carried');
});
