const assert = require('node:assert/strict');
const { join } = require('node:path');
const { test } = require('node:test');
const { createGame, applyAction } = require(join(process.env.BREAKFAST_TEST_DIR, 'core/rules.js'));
const {
    PACKAGE_BAG_ANCHOR, packageTarget, packagePhase, orderArmed, orderSealed, bagPresentation,
} = require(join(process.env.BREAKFAST_TEST_DIR, 'runtime/packaging-presentation.js'));

function makeLevel(orders, foods, mode = 'fixed') {
    return {
        id: 1,
        title: 'Test stall',
        mode,
        orders: orders.map((needs, index) => ({ id: 'AB'[index], needs })),
        foods: foods.map(([id, kind, blockedBy = []]) => ({ id, kind, blockedBy, slot: [0, 0, 0] })),
    };
}

test('A and B foods land in different counter bags, never the upper order rack', () => {
    const a = packageTarget('A');
    const b = packageTarget('B');
    assert.ok(a && b, 'both orders must have a bag target');
    assert.notDeepStrictEqual(a, b);
    for (const [target, sign] of [[a, -1], [b, 1]]) {
        assert.ok(Math.abs(target[0] - sign * PACKAGE_BAG_ANCHOR.x) < 1e-9, 'x must match the counter bag position');
        assert.ok(target[1] > 0 && target[1] < 1.5, 'the mouth sits at counter height, not the old upper order rack');
        assert.ok(Math.abs(target[2] - PACKAGE_BAG_ANCHOR.z) < 1e-9, 'z must reach the counter depth');
    }
    assert.equal(packageTarget('C'), null, 'unknown orders have no bag');
});

test('the bag arms on the first packed food and the note waits for the seal', () => {
    const phase = packagePhase([
        { type: 'toOrder', foodId: 'f1', orderId: 'A' },
        { type: 'toOrder', foodId: 'f2', orderId: 'A' },
    ], false);
    assert.equal(phase.instant, false);
    assert.deepEqual(phase.steps, [
        { kind: 'arm', orderId: 'A' },
        { kind: 'food', foodId: 'f1', orderId: 'A' },
        { kind: 'food', foodId: 'f2', orderId: 'A' },
    ]);
    assert.deepEqual(phase.sealed, []);
});

test('sealing follows the last food and the note lands after the seal', () => {
    const phase = packagePhase([
        { type: 'toOrder', foodId: 'f1', orderId: 'A' },
        { type: 'revealed', foodId: 'f3' },
        { type: 'toOrder', foodId: 'f2', orderId: 'A' },
        { type: 'sealed', orderId: 'A' },
    ], false);
    assert.deepEqual(phase.steps, [
        { kind: 'arm', orderId: 'A' },
        { kind: 'food', foodId: 'f1', orderId: 'A' },
        { kind: 'revealed', foodId: 'f3' },
        { kind: 'food', foodId: 'f2', orderId: 'A' },
        { kind: 'seal', orderId: 'A' },
        { kind: 'note', orderId: 'A' },
    ]);
    const kinds = phase.steps.map((step) => step.kind);
    assert.ok(kinds.indexOf('seal') > kinds.lastIndexOf('food'), 'the bag seals only after the last food enters');
});

test('auto handoff seals each order with its own note on its own bag', () => {
    const phase = packagePhase([
        { type: 'toOrder', foodId: 'f1', orderId: 'A' },
        { type: 'sealed', orderId: 'A' },
        { type: 'toOrder', foodId: 'f2', orderId: 'B' },
        { type: 'sealed', orderId: 'B' },
    ], false);
    assert.deepEqual(phase.sealed, ['A', 'B']);
    assert.deepEqual(phase.steps, [
        { kind: 'arm', orderId: 'A' },
        { kind: 'food', foodId: 'f1', orderId: 'A' },
        { kind: 'seal', orderId: 'A' },
        { kind: 'note', orderId: 'A' },
        { kind: 'arm', orderId: 'B' },
        { kind: 'food', foodId: 'f2', orderId: 'B' },
        { kind: 'seal', orderId: 'B' },
        { kind: 'note', orderId: 'B' },
    ]);
    const notes = phase.steps.filter((step) => step.kind === 'note');
    assert.deepEqual(notes.map((step) => step.orderId), ['A', 'B'], 'each sealed order gets exactly one note on its own bag');
});

test('reduced motion skips the timeline and presents the end state directly', () => {
    const phase = packagePhase([
        { type: 'toOrder', foodId: 'f1', orderId: 'A' },
        { type: 'sealed', orderId: 'A' },
    ], true);
    assert.equal(phase.instant, true);
    assert.equal(phase.steps.length, 0);
    assert.deepEqual(phase.sealed, ['A'], 'the sealed list still reports what the state must show');
});

test('armed and sealed derive from the real rules state so undo restores the presentation', () => {
    const level = makeLevel([{ soyMilk: 2 }, { bun: 1 }], [['soy1', 'soyMilk'], ['soy2', 'soyMilk'], ['bun', 'bun']]);
    let state = createGame(level);
    assert.equal(orderArmed(state, 'A'), false, 'the bag stays hidden before any food is packed');
    assert.equal(orderSealed(state.remainingByOrder.A), false);

    state = applyAction(state, { type: 'take', foodId: 'soy1' }).state;
    assert.equal(orderArmed(state, 'A'), true, 'the bag is visible from the first packed food');
    assert.equal(orderSealed(state.remainingByOrder.A), false, 'the completion note stays hidden while food remains');
    assert.equal(orderArmed(state, 'B'), false, 'the other order keeps its bag hidden');

    state = applyAction(state, { type: 'take', foodId: 'soy2' }).state;
    assert.equal(orderSealed(state.remainingByOrder.A), true, 'the note appears once the order is sealed');
    assert.equal(orderArmed(state, 'B'), false);

    state = applyAction(state, { type: 'take', foodId: 'bun' }).state;
    assert.equal(orderSealed(state.remainingByOrder.B), true);
    assert.equal(orderArmed(state, 'B'), true);

    const undone = applyAction(applyAction(createGame(level), { type: 'take', foodId: 'soy1' }).state, { type: 'undo' }).state;
    assert.equal(orderArmed(undone, 'A'), false, 'undo must bring the presentation back to the real state');
    assert.equal(orderSealed(undone.remainingByOrder.A), false);
    assert.equal(orderSealed(undefined), false, 'missing orders are never sealed');
});

test('the sealed bag alone carries completion: no note while food remains', () => {
    const level = makeLevel([{ soyMilk: 2 }, { bun: 1 }], [['soy1', 'soyMilk'], ['soy2', 'soyMilk'], ['bun', 'bun']]);
    let state = createGame(level);
    assert.deepEqual(bagPresentation(state, 'A'), { visible: false, foldClosed: false, noteVisible: false });

    state = applyAction(state, { type: 'take', foodId: 'soy1' }).state;
    assert.deepEqual(bagPresentation(state, 'A'), { visible: true, foldClosed: false, noteVisible: false },
        'a packing bag shows an open mouth and no note');

    state = applyAction(state, { type: 'take', foodId: 'soy2' }).state;
    assert.deepEqual(bagPresentation(state, 'A'), { visible: true, foldClosed: true, noteVisible: true },
        'the terminal presentation is the sealed bag with the handwritten note');
    assert.deepEqual(bagPresentation(state, 'B'), { visible: false, foldClosed: false, noteVisible: false });
});

test('undo, restart and backgrounding return the presentation to the real state', () => {
    const level = makeLevel([{ soyMilk: 2 }, { bun: 1 }], [['soy1', 'soyMilk'], ['soy2', 'soyMilk'], ['bun', 'bun']]);

    // Mid-animation undo during the sealing take: the snapshot before it had one food packed.
    const sealing = applyAction(applyAction(createGame(level), { type: 'take', foodId: 'soy1' }).state,
        { type: 'take', foodId: 'soy2' });
    assert.deepEqual(bagPresentation(sealing.state, 'A'), { visible: true, foldClosed: true, noteVisible: true });
    const undone = applyAction(sealing.state, { type: 'undo' }).state;
    assert.deepEqual(bagPresentation(undone, 'A'), { visible: true, foldClosed: false, noteVisible: false },
        'undo cancels the seal mid-flight and reopens the bag');

    // Restart clears every bag back to the initial level state.
    const restarted = applyAction(sealing.state, { type: 'restart' }).state;
    assert.deepEqual(bagPresentation(restarted, 'A'), { visible: false, foldClosed: false, noteVisible: false });
    assert.deepEqual(bagPresentation(restarted, 'B'), { visible: false, foldClosed: false, noteVisible: false });

    // Backgrounding re-derives the same presentation from the surviving state, leaving no second copy.
    const reread = bagPresentation(sealing.state, 'A');
    assert.deepEqual(bagPresentation(sealing.state, 'A'), reread);
    assert.deepEqual(reread, { visible: true, foldClosed: true, noteVisible: true });
});
