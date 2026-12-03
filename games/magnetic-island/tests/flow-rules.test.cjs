const assert = require('node:assert/strict');
const { join } = require('node:path');
const { test } = require('node:test');
const root = process.env.MAGNETIC_TEST_DIR;
const { buildFlowIndex, gapFilled, initialStates, isCleared, reachableLane, truckTargetX } = require(join(root, 'core/flow-rules.js'));
const { flow1, flow2, flow3 } = require(join(root, 'levels/flow-levels.js'));

test('第一关：初始车停在断口前，拨对档位就到对岸', () => {
    const index = buildFlowIndex(flow1);
    const states = initialStates(flow1);
    assert.equal(states['ring-a'], 0);
    assert.equal(gapFilled(flow1, 'gap-a', states, index), false);
    assert.equal(reachableLane(flow1, states, index), 0);
    // 停在缺口左边缘再让出车身
    assert.ok(Math.abs(truckTargetX(flow1, states, index) - (-1.25 - 0.42)) < 1e-6);
    assert.equal(isCleared(flow1, states, index), false);

    states['ring-a'] = 1;
    assert.equal(gapFilled(flow1, 'gap-a', states, index), true);
    assert.equal(isCleared(flow1, states, index), true);
    assert.ok(Math.abs(truckTargetX(flow1, states, index) - (flow1.route.finishX - 0.1)) < 1e-6);
});

test('第一关：档位 2 是死位，车过不去', () => {
    const index = buildFlowIndex(flow1);
    const states = initialStates(flow1);
    states['ring-a'] = 2;
    assert.equal(isCleared(flow1, states, index), false);
});

test('第二关：拨对一段只走一段', () => {
    const index = buildFlowIndex(flow2);
    const states = initialStates(flow2);
    assert.equal(reachableLane(flow2, states, index), 0);
    // 左环通了，只能到中间落脚岛
    states['ring-left'] = 1;
    assert.equal(reachableLane(flow2, states, index), 1);
    const mid = truckTargetX(flow2, states, index);
    assert.ok(Math.abs(mid - (0.2 - 0.42)) < 1e-6, `应停在第二个缺口前，实际 ${mid}`);
    assert.equal(isCleared(flow2, states, index), false);
    // 右环也通了才到终点
    states['ring-right'] = 1;
    assert.equal(reachableLane(flow2, states, index), 2);
    assert.equal(isCleared(flow2, states, index), true);
});

test('第三关：桥通了但闸门没开，车停在闸门前', () => {
    const index = buildFlowIndex(flow3);
    const states = initialStates(flow3);
    states['ring-bridge'] = 1;
    assert.equal(reachableLane(flow3, states, index), 1);
    assert.equal(isCleared(flow3, states, index), false);
    const beforeGate = truckTargetX(flow3, states, index);
    assert.ok(Math.abs(beforeGate - (flow3.gate.x - 0.42)) < 1e-6, `应停在闸门前，实际 ${beforeGate}`);

    states['ring-gate'] = 1;
    assert.equal(isCleared(flow3, states, index), true);
    assert.ok(truckTargetX(flow3, states, index) > beforeGate);
});

test('三关的缺口都由自己环里的构件填，档位 1 是唯一解', () => {
    for (const level of [flow1, flow2, flow3]) {
        const index = buildFlowIndex(level);
        for (const gap of level.route.gaps) {
            assert.equal(gap.filledAt, 1, `${level.id}/${gap.id} 的通关档位应为 1`);
            const ringId = index.ringOfPart[gap.filler];
            assert.ok(ringId, `${gap.filler} 必须挂在某个环下`);
            const ring = level.rings.find((r) => r.id === ringId);
            assert.ok(ring.cargos.some((c) => c.partId === gap.filler));
            // 其余两个档位都不能算填上
            for (const dead of [0, 2]) {
                const states = initialStates(level);
                states[ringId] = dead;
                assert.equal(gapFilled(level, gap.id, states, index), false, `${level.id}/${gap.id} 档位 ${dead} 不应通过`);
            }
        }
    }
});
