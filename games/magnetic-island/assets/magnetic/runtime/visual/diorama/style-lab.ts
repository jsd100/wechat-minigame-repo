// 风格实验室入口：只读 URL/localStorage，不依赖关卡、磁核或 HUD。
import { Layers, Mesh, Node, primitives, sys, utils } from 'cc';
import { CAMERA_CONFIG } from '../../../core/camera-config';
import type { MaterialLibrary } from '../material-lib';
import { attachMesh, gearAt, latticeBeam, latticeTower, rotor, TOWER_HEIGHT, v } from '../model-kit';
import { GeometryBuilder } from '../geo-builder';

export interface StyleLabView {
    yawDeg: number;
    pitchDeg: number;
}

function readNumber(value: string | null, fallback: number): number {
    if (value === null) return fallback;
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function readParam(name: string): string | null {
    try {
        if (typeof location !== 'undefined' && location.search) {
            const params = new URLSearchParams(location.search);
            const value = params.get(name);
            if (value !== null) return value;
        }
    } catch {
        // 微信小游戏没有 location；走 localStorage。
    }
    try {
        return sys.localStorage?.getItem(name) ?? null;
    } catch {
        return null;
    }
}

/** 命中 `?styleLab=1&yaw=45&pitch=26` 或 localStorage 同名键时返回取景。 */
export function readStyleLab(): StyleLabView | null {
    const enabled = readParam('styleLab');
    if (enabled !== '1' && enabled !== 'true') return null;
    return {
        yawDeg: readNumber(readParam('yaw'), 0),
        pitchDeg: readNumber(readParam('pitch'), CAMERA_CONFIG.pitchDeg),
    };
}

// ---- 风格实验室专用英雄件剪影 ----
// 这些不是最终资产：塔/齿轮/木箱只是把“任意角度都要读得出来”的密度和剪影先摆出来，
// Task 5/6 会用 GLB 资产替换。塔缩小到不顶穿画面，齿轮和箱子给出可读的低模细节。
function meshNode(parent: Node, name: string, mesh: Mesh, material: ReturnType<MaterialLibrary['brass']>, shadows = true): Node {
    const node = new Node(name);
    node.layer = Layers.Enum.DEFAULT;
    node.setParent(parent);
    attachMesh(node, mesh, material, shadows);
    return node;
}

function shadowDisc(parent: Node, lib: MaterialLibrary, x: number, z: number, rx: number, rz: number, alpha = 0.10): void {
    const node = new Node('接地影');
    node.layer = Layers.Enum.DEFAULT;
    node.setParent(parent);
    node.setPosition(x, 0.184, z);
    node.setScale(rx, 1, rz);
    attachMesh(node, utils.createMesh(primitives.cylinder(1, 1, 0.002, 24)), lib.shadow(alpha), false);
}

/** 把 legacy 塔缩到取景内，并在草地上摆出齿轮/木箱/格构梁的密度参照。 */
export function decorateStyleHeroes(island: Node, lib: MaterialLibrary): void {
    // 旧塔只作为“可读性对照”保留在场景里会穿帮，直接隐藏；用缩小版格构塔重搭英雄剪影。
    const legacyTower = island.getChildByName('风机塔');
    if (legacyTower) legacyTower.active = false;
    const legacyRotor = island.getChildByName('叶轮');
    if (legacyRotor) legacyRotor.active = false;
    for (const child of island.children.slice()) {
        if (child.name.startsWith('塔基底座')) child.setScale(0.82, 0.82, 0.82);
    }

    const towerRoot = new Node('风格塔');
    towerRoot.layer = Layers.Enum.DEFAULT;
    towerRoot.setParent(island);
    towerRoot.setPosition(0, 0.18, -0.55);
    const height = TOWER_HEIGHT * 0.56;
    const brass = new GeometryBuilder();
    latticeTower(brass, height, 0.66, 0.38);
    meshNode(towerRoot, '塔架', brass.build(), lib.brass(2));

    const rotorRoot = new Node('风格叶轮');
    rotorRoot.layer = Layers.Enum.DEFAULT;
    rotorRoot.setParent(towerRoot);
    rotorRoot.setPosition(0, height + 0.25, 0.28);
    const rotorBrass = new GeometryBuilder();
    const rotorSail = new GeometryBuilder();
    rotor(rotorBrass, rotorSail, 1.15);
    meshNode(rotorRoot, '叶轮黄铜', rotorBrass.build(), lib.brass(1));
    meshNode(rotorRoot, '叶轮帆', rotorSail.build(), lib.enamel([0.961, 0.937, 0.863, 1]));

    // 塔身搪瓷板：让塔从“细线框”变成有体块的英雄件，颜色只留奶油/青两色。
    const cream = new GeometryBuilder();
    const teal = new GeometryBuilder();
    for (let i = 0; i < 3; i += 1) {
        const y = 0.78 + i * 0.68;
        const half = 0.62 - (y / height) * 0.24;
        cream.add({ geometry: primitives.box({ width: 0.50, height: 0.44, length: 0.035 }), position: v(0, y, half + 0.02) });
        cream.add({ geometry: primitives.box({ width: 0.50, height: 0.44, length: 0.035 }), position: v(0, y, -half - 0.02) });
        teal.add({ geometry: primitives.box({ width: 0.035, height: 0.44, length: 0.50 }), position: v(half + 0.02, y, 0) });
        teal.add({ geometry: primitives.box({ width: 0.035, height: 0.44, length: 0.50 }), position: v(-half - 0.02, y, 0) });
    }
    meshNode(towerRoot, '塔板奶油', cream.build(), lib.enamel([0.961, 0.937, 0.863, 1]));
    meshNode(towerRoot, '塔板青', teal.build(), lib.enamel([0.376, 0.741, 0.722, 1]));

    const gears = new GeometryBuilder();
    gearAt(gears, 0.62, v(-1.55, 0.18 + 0.62, 0.80), v(0, 18, 0), 12);
    gearAt(gears, 0.46, v(1.58, 0.18 + 0.46, 0.42), v(0, -24, 0), 10);
    gearAt(gears, 0.34, v(0.18, 0.18 + 0.34, 1.62), v(0, 8, 0), 9);
    meshNode(island, '风格齿轮组', gears.build(), lib.brass(1));
    shadowDisc(island, lib, -1.55, 0.80, 0.80, 0.62, 0.10);
    shadowDisc(island, lib, 1.58, 0.42, 0.64, 0.52, 0.10);
    shadowDisc(island, lib, 0.18, 1.62, 0.50, 0.50, 0.09);

    const beam = new GeometryBuilder();
    latticeBeam(beam, 1.5, 0.24, 0.14);
    const beamNode = meshNode(island, '风格格构梁', beam.build(), lib.brass(2));
    beamNode.setPosition(0.15, 0.18 + 0.14, 1.18);
    beamNode.setRotationFromEuler(0, 14, 0);
    shadowDisc(island, lib, 0.15, 1.18, 0.85, 0.30, 0.09);

    const crateSpecs: Array<[number, number, number, [number, number, number, number]]> = [
        [-2.05, 0.18, -0.45, [0.961, 0.937, 0.863, 1]],
        [2.10, 0.18, -0.55, [0.376, 0.741, 0.722, 1]],
        [1.05, 0.18, 1.15, [0.898, 0.443, 0.376, 1]],
    ];
    for (let i = 0; i < crateSpecs.length; i += 1) {
        const [x, y, z, color] = crateSpecs[i];
        const b = new GeometryBuilder();
        b.add({ geometry: primitives.box({ width: 0.52, height: 0.42, length: 0.52 }), position: v(0, 0.21, 0) });
        b.add({ geometry: primitives.box({ width: 0.56, height: 0.06, length: 0.56 }), position: v(0, 0.08, 0) });
        b.add({ geometry: primitives.box({ width: 0.56, height: 0.06, length: 0.56 }), position: v(0, 0.34, 0) });
        const crate = meshNode(island, `风格木箱${i}`, b.build(), lib.enamel(color));
        crate.setPosition(x, y, z);
        crate.setRotationFromEuler(0, (i * 29) - 20, 0);
        shadowDisc(island, lib, x, z, 0.36, 0.36, 0.11);
    }
}
