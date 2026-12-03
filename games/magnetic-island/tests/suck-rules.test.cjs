const assert = require('node:assert/strict');
const { join } = require('node:path');
const { test } = require('node:test');
const root = process.env.MAGNETIC_TEST_DIR;
const {
    MAGNET_TIERS, canReach, canSuck, comboRadiusBonus, effRadius, isBlocked, liftHeight, rankLabel,
    starsFor, tierForMass, totalSuckableMass,
} = require(join(root, 'core/suck-rules.js'));
const { suck1, suck2, suck3, suck4, suck5, SUCK_LEVELS } = require(join(root, 'levels/suck-levels.js'));

test('磁力等级：累计质量跨过阈值就升级，满级封顶', () => {
    assert.equal(tierForMass(0).level, 1);
    assert.equal(MAGNET_TIERS.length, 6);
    for (let i = 1; i < MAGNET_TIERS.length; i += 1) {
        const need = MAGNET_TIERS[i].need;
        assert.equal(tierForMass(need - 0.01).level, i, `差一点不该升到 ${i + 1} 级`);
        assert.equal(tierForMass(need).level, i + 1, `${need} 应该升到 ${i + 1} 级`);
    }
    assert.equal(tierForMass(99999).level, 6);
});

test('可吸判定：等级不够就吸不动，封顶后什么都能吸', () => {
    const screw = { id: 'a', kind: 'screw', mass: 0.35, pos: [0, 0, 0], size: [0.1, 0.1, 0.1] };
    const tower = { id: 'b', kind: 'tower', mass: 45, pos: [0, 0, 0], size: [0.6, 1, 0.6] };
    assert.equal(canSuck(screw, 1), true);
    assert.equal(canSuck(tower, 1), false);
    assert.equal(canSuck(tower, 4), false);   // 上限 25
    assert.equal(canSuck(tower, 5), true);    // 上限 70
    assert.equal(canSuck({ ...tower, fixed: true }, 6), false);
});

test('支援关系：支撑件还在就吸不动', () => {
    const body = { id: 'body', kind: 'tower', mass: 42, pos: [0, 0, 0], size: [0.6, 1, 0.6], supportBy: ['leg-0', 'leg-1'] };
    assert.equal(isBlocked(body, new Set(['leg-0', 'leg-1'])), true);
    assert.equal(isBlocked(body, new Set(['leg-0'])), true);
    assert.equal(isBlocked(body, new Set()), false);
    assert.equal(isBlocked({ ...body, supportBy: undefined }, new Set(['leg-0'])), false);
});

test('连击半径：每四层 +8%，最高 +48%', () => {
    assert.equal(comboRadiusBonus(0), 0);
    assert.equal(comboRadiusBonus(3), 0);
    assert.equal(comboRadiusBonus(4), 0.08);
    assert.equal(comboRadiusBonus(20), 0.4);
    assert.equal(comboRadiusBonus(40), 0.48);
    const base = MAGNET_TIERS[0].radius;
    assert.ok(Math.abs(effRadius(1, 0) - base) < 1e-9);
    assert.ok(Math.abs(effRadius(1, 40) - base * 1.48) < 1e-9);
});

test('星级：按占比给 0–3 星', () => {
    const th = [0.55, 0.7, 0.85];
    assert.equal(starsFor(0.54, th), 0);
    assert.equal(starsFor(0.55, th), 1);
    assert.equal(starsFor(0.7, th), 2);
    assert.equal(starsFor(0.85, th), 3);
    assert.equal(rankLabel(0), '未通关');
    assert.equal(rankLabel(3), '吸空整岛');
});

test('关卡数据：五关合法，总质量撑得住本关需要', () => {
    assert.equal(SUCK_LEVELS.length, 5);
    for (const lv of SUCK_LEVELS) {
        assert.ok(lv.duration > 0);
        assert.ok(lv.items.length > 20);
        assert.equal(new Set(lv.items.map((i) => i.id)).size, lv.items.length, `${lv.id} 有重复 id`);
        const total = totalSuckableMass(lv);
        // 前几关要求能升到满级；第 4 关 heaviest 只要 5 级，不必凑满级
        const needTop = lv.id === 'suck-4' ? 170 : MAGNET_TIERS[MAGNET_TIERS.length - 1].need;
        assert.ok(total > needTop, `${lv.id} 总质量 ${total} 不足以支撑本关`);
    }
});

test('第一关：开局脚下就有能吸的东西，不会卡住', () => {
    const near = suck1.items.filter((i) => !i.fixed && Math.hypot(i.pos[0], i.pos[2]) < effRadius(1, 0));
    const easy = near.filter((i) => i.mass <= 1.0);
    assert.ok(easy.length >= 4, `开局半径内只有 ${easy.length} 件 1 级可吸物`);
});

test('第三关：岩柱固定不可吸，且不计入可吸总质量', () => {
    // 只挑真正的岩障：slab-3 也是 rock，但它是可塌落的板子，不该算进固定障碍
    const rocks = suck3.items.filter((i) => i.kind === 'rock' && i.id.startsWith('rock-'));
    assert.ok(rocks.length >= 3, '第 3 关缺少岩障');
    for (const r of rocks) assert.equal(r.fixed, true, `${r.id} 应该吸不动`);
    const fixedMass = rocks.reduce((n, r) => n + r.mass, 0);
    assert.equal(fixedMass, 0, '固定岩石不应贡献质量');
    assert.ok(totalSuckableMass(suck3) > totalSuckableMass(suck2) * 0.8);
});

test('第二关：塔腿压着塔身，腿没拆完塔身不可吸', () => {
    const legs = suck2.items.filter((i) => i.group === 'tower' && i.kind === 'beam');
    const bodies = suck2.items.filter((i) => i.kind === 'tower' && i.group === 'tower');
    assert.equal(legs.length, 4);
    assert.ok(bodies.length >= 3);

    const remaining = new Set(suck2.items.map((i) => i.id));
    assert.equal(isBlocked(bodies[0], remaining), true);
    for (const l of legs) remaining.delete(l.id);
    assert.equal(isBlocked(bodies[0], remaining), false);
    // 承重件固定为四条腿，不靠“组内没有 supportBy”推断
    assert.deepEqual(suck2.collapseRoots, legs.map((l) => l.id));
});

test('高度门槛：塔顶吸不到，塌落高度吸得到', () => {
    // 单调递增，六级封顶
    for (let i = 2; i <= 6; i += 1) assert.ok(liftHeight(i) > liftHeight(i - 1));
    assert.equal(liftHeight(1), 0.58);

    const CORE = 0.52;
    const legs = suck2.items.find((i) => i.kind === 'beam' && i.group === 'tower');
    const cap = suck2.items.find((i) => i.id === 'cap-0');
    assert.ok(legs && cap);
    // 塔腿贴着地面：初始磁力就够得到
    assert.equal(canReach(1, legs.pos[1], CORE), true);
    // 塔顶：满级也够不到，必须先塌下来
    assert.equal(canReach(6, cap.pos[1], CORE), false);
    // 塌落后落到 y=0.30：任何等级都吸得到
    assert.equal(canReach(1, 0.30, CORE), true);
});

test('第四关：四根墩子拆三根就倒，倒向由留下的那根决定', () => {
    const roots = suck4.collapseRoots;
    assert.equal(roots.length, 4);
    assert.equal(suck4.collapseThreshold, 2, '拆两根就该倒，留两根的组合决定倒向');
    // 平台靠墩子撑着，墩子没拆完吸不动
    const deck = suck4.items.find((i) => i.id === 'deck-0');
    assert.ok(deck?.supportBy?.length === 4);
    // 矿口件被平台压着
    const pit = suck4.items.filter((i) => suck4.slab.pitItems.includes(i.id));
    assert.equal(pit.length, 8);
    for (const p of pit) assert.deepEqual(p.supportBy, ['deck-0']);

    // 四根墩子绕平台中心排布，东西两侧各一根：留哪根就是选倒向
    const xs = suck4.items.filter((i) => roots.includes(i.id)).map((i) => i.pos[0]);
    const zs = suck4.items.filter((i) => roots.includes(i.id)).map((i) => i.pos[2]);
    assert.ok(Math.max(...xs) - Math.min(...xs) > 1.4, '东西两侧都要有墩子');
    assert.ok(Math.max(...zs) - Math.min(...zs) > 1.4, '南北两侧都要有墩子');
    // 矿口在平台覆盖范围内（平台塌下来就是砸在它上面）
    const pitXs = pit.map((p) => p.pos[0]);
    const pitZs = pit.map((p) => p.pos[2]);
    const px = pitXs.reduce((a, b) => a + b, 0) / pitXs.length;
    const pz = pitZs.reduce((a, b) => a + b, 0) / pitZs.length;
    assert.ok(Math.abs(px - deck.pos[0]) < 1.2 && Math.abs(pz - deck.pos[2]) < 1.2);
    // 平台自己就是砸击物：塌落 0.8 秒后按落点砸碎
    assert.equal(suck4.slab?.id, 'deck-0');
});

test('每一关都不会卡死：吸光其余件后，磁力足以吸走最重的那件', () => {
    for (const lv of SUCK_LEVELS) {
        const suckable = lv.items.filter((i) => !i.fixed);
        const total = totalSuckableMass(lv);
        const heaviest = Math.max(...suckable.map((i) => i.mass));
        const rest = total - heaviest;
        // 能吸最重件的最低等级
        const needTier = MAGNET_TIERS.find((t) => heaviest <= t.massCap + 1e-6);
        assert.ok(needTier, `${lv.id} 最重件 ${heaviest} 超过满级上限`);
        const reachable = tierForMass(rest).level;
        assert.ok(
            reachable >= needTier.level,
            `${lv.id} 会卡死：吸完其余 ${Math.round(rest)} 只能到 ${reachable} 级，但 ${heaviest} 需要 ${needTier.level} 级`,
        );
    }
});

test('每件都够得到：高度在满级抬起范围内，或属于可塌落结构', () => {
    const CORE = 0.52;
    for (const lv of SUCK_LEVELS) {
        const top = tierForMass(totalSuckableMass(lv));
        for (const it of lv.items) {
            if (it.fixed) continue;
            const dy = it.pos[1] - CORE;
            if (dy <= liftHeight(top.level) + 1e-6) continue;
            // 够不到就必须能塌下来：属于塌落组且有支撑，或者挂在浮岛上（浮岛倒了它跟着倒）
            const inSky = !!lv.skyIsland && lv.skyIsland.bodyIds.includes(it.id);
            const groups = lv.collapseGroup
                ? (Array.isArray(lv.collapseGroup) ? lv.collapseGroup : [lv.collapseGroup])
                : [];
            const collapseOk = inSky || (groups.includes(it.group) && !!it.supportBy?.length);
            assert.ok(
                collapseOk,
                `${lv.id}/${it.id} 高 ${dy.toFixed(2)} 超过满级抬起 ${liftHeight(top.level).toFixed(2)}，又不在塌落组里，永远吸不到`,
            );
        }
    }
});

test('磁核够得着每一件：磁核最远走到 3.2，剩余距离要在吸附半径内', () => {
    const CORE_MAX_R = 3.2;
    const RADIUS = 1.35;
    for (const lv of SUCK_LEVELS) {
        for (const it of lv.items) {
            if (it.fixed) continue;
            const r = Math.hypot(it.pos[0], it.pos[2]);
            const gap = Math.max(0, r - CORE_MAX_R);
            assert.ok(gap <= RADIUS, `${lv.id}/${it.id} 在 r=${r.toFixed(2)}，磁核走到 ${CORE_MAX_R} 还差 ${gap.toFixed(2)} > ${RADIUS}`);
        }
    }
});

test('支撑引用完整：supportBy / collapseRoots 指向真实存在的件，且不自引用', () => {
    for (const lv of SUCK_LEVELS) {
        const ids = new Set(lv.items.map((i) => i.id));
        for (const it of lv.items) {
            for (const s of it.supportBy ?? []) {
                assert.ok(ids.has(s), `${lv.id}/${it.id} 引用了不存在的支撑 ${s}`);
                assert.notEqual(s, it.id, `${lv.id}/${it.id} 自引用`);
            }
        }
        for (const r of lv.collapseRoots ?? []) {
            assert.ok(ids.has(r), `${lv.id} collapseRoots 引用了不存在的 ${r}`);
        }
        for (const [g, roots] of Object.entries(lv.collapseRootsByGroup ?? {})) {
            for (const r of roots) assert.ok(ids.has(r), `${lv.id}/${g} 引用了不存在的承重件 ${r}`);
        }
        for (const p of lv.pitItems ?? []) {
            assert.ok(ids.has(p), `${lv.id} pitItems 引用了不存在的 ${p}`);
        }
    }
});

test('塌落阈值有效：拆到阈值根数一定够触发，且阈值不超过根数', () => {
    for (const lv of SUCK_LEVELS) {
        if (!lv.collapseRoots) continue;
        const n = lv.collapseRoots.length;
        const need = lv.collapseThreshold ?? n;
        assert.ok(need >= 1 && need <= n, `${lv.id} 阈值 ${need} 不在 1..${n}`);
    }
});

test('第五关：浮岛支柱、钟楼、石板与矿的引用完整，且支柱要 4 级才拆得动', () => {
    const lv = suck5;
    assert.ok(lv.skyIsland, '第五关要有浮岛');
    assert.ok(lv.slab, '第五关要有石板');
    const ids = new Set(lv.items.map((i) => i.id));
    for (const id of lv.skyIsland.pillarIds) assert.ok(ids.has(id), `支柱 ${id} 不存在`);
    for (const id of lv.skyIsland.bodyIds) assert.ok(ids.has(id), `钟楼 ${id} 不存在`);
    for (const id of lv.slab.pitItems) assert.ok(ids.has(id), `矿 ${id} 不存在`);
    assert.ok(ids.has(lv.slab.id), '石板件不存在');

    const pillar = lv.items.find((i) => i.id === lv.skyIsland.pillarIds[0]);
    assert.equal(canSuck(pillar, 3), false, '3 级不该拆得动支柱');
    assert.equal(canSuck(pillar, 4), true, '4 级要能拆');

    // 石板兜底：砸偏了也要吸得走，不能卡死；4 级吸不动，所以“砸”是 4 级唯一路径
    const slab = lv.items.find((i) => i.id === lv.slab.id);
    assert.equal(canSuck(slab, 4), false, '4 级不该吸得动石板，否则没人会去拆支柱');
    assert.equal(canSuck(slab, 5), true, '砸偏了 5 级要能吸走（兜底）');
});

test('第五关：留西柱倒东砸正、留东北柱倒西南砸偏', () => {
    const lv = suck5;
    const slab = lv.items.find((i) => i.id === lv.slab.id);
    const dist = lv.skyIsland.radius * 0.9;
    const d = (x, z) => Math.hypot(x - slab.pos[0], z - slab.pos[2]);
    // 留西边那根（a=π）→ 倒向正东
    const east = d(dist, 0);
    assert.ok(east <= lv.slab.hitRadius, `留西柱应砸正，实际 ${east.toFixed(2)}`);
    // 留东北那根（a=π+4π/3）→ 倒向西南：砸偏，且要能砸到西侧的塔
    const a3 = Math.PI + (4 * Math.PI) / 3;
    const dirX = -Math.cos(a3);
    const dirZ = -Math.sin(a3);
    const southWest = d(dirX * dist, dirZ * dist);
    assert.ok(southWest > lv.slab.grazeRadius, `留东北柱应砸偏，实际 ${southWest.toFixed(2)}`);
});

test('第五关：浮岛往西南倒能砸够塔腿（连锁够触发）', () => {
    const lv = suck5;
    const dist = lv.skyIsland.radius * 0.9;
    const a3 = Math.PI + (4 * Math.PI) / 3;
    const lx = lv.skyIsland.pos[0] - Math.cos(a3) * dist;
    const lz = lv.skyIsland.pos[2] - Math.sin(a3) * dist;
    const r = lv.chainRadius ?? 1.5;
    const hit = lv.collapseRoots.filter((id) => {
        const it = lv.items.find((i) => i.id === id);
        return Math.hypot(it.pos[0] - lx, it.pos[2] - lz) <= r;
    });
    const need = lv.collapseThreshold ?? lv.collapseRoots.length;
    assert.ok(hit.length >= need, `只砸到 ${hit.length} 根塔腿，但塌落需要 ${need} 根`);
});

// 可通关性：从 0 质量开始，每次只吸“当前等级吸得动的最小件”，模拟最笨的玩家。
// 如果这样都吸不完，说明存在质量死锁——玩家会卡在某个等级，剩下的全提示“等级不够”。
function greedyClear(level) {
    let mass = 0;
    const alive = new Map(level.items.filter((i) => !i.fixed).map((i) => [i.id, i]));
    const dead = new Set(level.items.filter((i) => i.fixed).map((i) => i.id));
    // 被支撑的件要等支撑物先死，否则真实游戏里它一直是 blocked，根本吸不到
    const unlocked = (it) => !it.supportBy || it.supportBy.every((id) => dead.has(id));
    let guard = 0;
    while (alive.size > 0 && guard < 800) {
        guard += 1;
        const cap = MAGNET_TIERS[tierForMass(mass).level - 1].massCap;
        let pick = null;
        for (const it of alive.values()) {
            if (it.mass > cap || !unlocked(it)) continue;
            if (!pick || it.mass < pick.mass) pick = it;
        }
        if (!pick) break;
        alive.delete(pick.id);
        dead.add(pick.id);
        mass += pick.mass;
    }
    return { left: [...alive.values()], mass };
}

for (const level of SUCK_LEVELS) {
    test(`可通关性：${level.id} 不存在质量死锁`, () => {
        const { left, mass } = greedyClear(level);
        const names = left.map((i) => `${i.id}:${i.mass}`).join(', ');
        assert.equal(
            left.length, 0,
            `${level.id} 还剩 ${left.length} 件吸不动（累计 ${Math.round(mass)}）：${names}`,
        );
    });
}
