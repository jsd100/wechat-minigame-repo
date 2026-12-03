const assert = require('node:assert/strict');
const { join } = require('node:path');
const { test } = require('node:test');
const root = process.env.MAGNETIC_TEST_DIR;
const {
    MAGNET_TIERS, canReach, canSuck, comboRadiusBonus, effRadius, isBlocked, liftHeight, rankLabel,
    starsFor, tierForMass, totalSuckableMass,
} = require(join(root, 'core/suck-rules.js'));
const { suck1, suck2, suck3, suck4, SUCK_LEVELS } = require(join(root, 'levels/suck-levels.js'));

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

test('关卡数据：四关合法，总质量撑得住本关需要', () => {
    assert.equal(SUCK_LEVELS.length, 4);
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
    const rocks = suck3.items.filter((i) => i.kind === 'rock');
    assert.ok(rocks.length >= 3, '第 3 关缺少岩障');
    for (const r of rocks) assert.equal(r.fixed, true, `${r.id} 应该吸不动`);
    const fixedMass = rocks.reduce((n, r) => n + r.mass, 0);
    assert.equal(fixedMass, 0, '固定岩石不应贡献质量');
    assert.ok(totalSuckableMass(suck3) > totalSuckableMass(suck2) * 0.8);
});

test('第二关：塔腿压着塔身，腿没拆完塔身不可吸', () => {
    const legs = suck2.items.filter((i) => i.group === 'tower' && i.kind === 'beam');
    const bodies = suck2.items.filter((i) => i.kind === 'tower');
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
    assert.equal(suck4.collapseThreshold, 3, '拆三根就该倒');
    // 平台靠墩子撑着，墩子没拆完吸不动
    const deck = suck4.items.find((i) => i.id === 'deck-0');
    assert.ok(deck?.supportBy?.length === 4);
    // 矿口件被平台压着
    const pit = suck4.items.filter((i) => suck4.pitItems.includes(i.id));
    assert.equal(pit.length, 8);
    for (const p of pit) assert.deepEqual(p.supportBy, ['deck-0']);

    // 四根墩子绕平台中心排布，东西两侧各一根：留哪根就是选倒向
    const xs = suck4.items.filter((i) => roots.includes(i.id)).map((i) => i.pos[0]);
    const zs = suck4.items.filter((i) => roots.includes(i.id)).map((i) => i.pos[2]);
    assert.ok(Math.max(...xs) - Math.min(...xs) > 1.4, '东西两侧都要有墩子');
    assert.ok(Math.max(...zs) - Math.min(...zs) > 1.4, '南北两侧都要有墩子');
    // 矿口在平台覆盖范围内
    assert.ok(Math.abs(suck4.pit[0] - deck.pos[0]) < 1.2 && Math.abs(suck4.pit[1] - deck.pos[2]) < 1.2);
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
            // 够不到就必须能塌下来：属于塌落组、且有支撑可以拆
            const collapseOk = !!lv.collapseGroup && it.group === lv.collapseGroup && !!it.supportBy?.length;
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
