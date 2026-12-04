// 风格实验室入口：只读 URL/localStorage，不依赖关卡、磁核或 HUD。
import { Layers, Mesh, MeshRenderer, Node, primitives, sys, utils } from 'cc';
import { CAMERA_CONFIG } from '../../../core/camera-config';
import type { MaterialLibrary } from '../material-lib';
import { attachMesh, gearAt, latticeBeam, latticeTower, rotor, TOWER_HEIGHT, v } from '../model-kit';
import { GeometryBuilder } from '../geo-builder';
import { hexToSrgb } from './material';
import { VISUAL_PALETTE } from '../../../core/visual-palette';
import type { DioramaAssetKit } from './asset-kit';
import { instantiateCrate, instantiateGear, instantiateTower } from './asset-kit';
import type { CrateVariant } from './asset-kit';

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
    attachMesh(node, utils.createMesh(primitives.cylinder(1, 1, 0.002, { radialSegments: 24 })), lib.shadow(alpha), false);
}

/** 把 legacy 塔缩到取景内，并在草地上摆出齿轮/木箱/格构梁的密度参照。 */
export function decorateStyleHeroes(island: Node, lib: MaterialLibrary, kit: DioramaAssetKit | null = null): void {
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
    towerRoot.setPosition(-1.32, 0.18, 0.08);
    towerRoot.setRotationFromEuler(0, 14, 0);
    shadowDisc(island, lib, -1.32, 0.08, 0.58, 0.52, 0.20);
    const towerNode = kit ? instantiateTower(kit) : null;
    if (towerNode) {
        towerNode.setParent(towerRoot);
        towerNode.setPosition(0, 0, 0);
        towerNode.setScale(0.68, 0.68, 0.68);
        for (const renderer of towerNode.getComponentsInChildren(MeshRenderer)) {
            renderer.setMaterial(lib.heroSoft(), 0);
        }
    } else {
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
    }

    // 齿轮平放在草地上，读成机械零件而不是立起来的花。
    const gearSpecs: Array<[number, number, number, number]> = [
        [0.62, 1.15, 1.20, 12],
        [1.62, 0.55, 0.95, 28],
        [0.25, 2.15, 0.68, -16],
    ];
    let gearKitUsed = false;
    for (const [x, z, scale, yaw] of gearSpecs) {
        const gearNode = kit ? instantiateGear(kit) : null;
        if (!gearNode) break;
        gearKitUsed = true;
        gearNode.setParent(island);
        gearNode.setPosition(x, 0.235, z);
        gearNode.setRotationFromEuler(0, yaw, 0);
        gearNode.setScale(scale, scale, scale);
        for (const renderer of gearNode.getComponentsInChildren(MeshRenderer)) {
            renderer.setMaterial(lib.hero(), 0);
        }
    }
    if (!gearKitUsed) {
        const gears = new GeometryBuilder();
        gearAt(gears, 0.62, v(0.62, 0.18 + 0.62, 1.15), v(0, 12, 0), 14);
        gearAt(gears, 0.46, v(1.62, 0.18 + 0.46, 0.55), v(0, 28, 0), 12);
        gearAt(gears, 0.34, v(0.25, 0.18 + 0.34, 2.15), v(0, -16, 0), 10);
        meshNode(island, '风格齿轮组', gears.build(), lib.brass(1));
    }
    shadowDisc(island, lib, 0.62, 1.15, 0.78, 0.72, 0.16);
    shadowDisc(island, lib, 1.62, 0.55, 0.62, 0.56, 0.16);
    shadowDisc(island, lib, 0.25, 2.15, 0.46, 0.40, 0.14);

    const beam = new GeometryBuilder();
    latticeBeam(beam, 1.5, 0.24, 0.14);
    const beamNode = meshNode(island, '风格格构梁', beam.build(), lib.brass(2));
    beamNode.setPosition(-0.92, 0.18 + 0.14, -0.95);
    beamNode.setRotationFromEuler(0, 48, 0);
    shadowDisc(island, lib, -0.92, -0.95, 0.85, 0.30, 0.09);

    // 蓝绿色灌木丛：参考图里岛面右侧的“低多边形芽团”。
    const bush = new GeometryBuilder();
    const bushClusters: Array<[number, number, number]> = [
        [2.05, 1.55, 0.24],
        [2.48, 1.10, 0.18],
        [-2.15, 1.45, 0.20],
        [1.72, 2.30, 0.15],
    ];
    for (const [bx, bz, bs] of bushClusters) {
        bush.add({ geometry: primitives.sphere(1, { segments: 6 }), position: v(bx - bs * 0.5, 0.18 + bs * 0.55, bz), scale: v(bs * 0.9, bs * 0.85, bs * 0.9) });
        bush.add({ geometry: primitives.sphere(1, { segments: 6 }), position: v(bx + bs * 0.45, 0.18 + bs * 0.50, bz + bs * 0.2), scale: v(bs * 0.75, bs * 0.80, bs * 0.75) });
        bush.add({ geometry: primitives.sphere(1, { segments: 6 }), position: v(bx, 0.18 + bs * 0.85, bz - bs * 0.35), scale: v(bs * 0.60, bs * 0.65, bs * 0.60) });
    }
    meshNode(island, '风格灌木', bush.build(), lib.enamel([0.46, 0.82, 0.78, 1]));
    const bushTips = new GeometryBuilder();
    for (const [bx, bz, bs] of bushClusters) {
        bushTips.add({ geometry: primitives.sphere(1, { segments: 6 }), position: v(bx, 0.18 + bs * 1.05, bz + bs * 0.1), scale: v(bs * 0.34, bs * 0.30, bs * 0.34) });
    }
    meshNode(island, '风格灌木尖', bushTips.build(), lib.enamel([0.58, 0.90, 0.85, 1]));

    // 几块扁平石板，给草面一点硬边参照。
    const stones = new GeometryBuilder();
    const stoneSpecs: Array<[number, number, number]> = [[-0.55, 2.15, 0.20], [2.35, 0.15, 0.16], [0.10, 0.10, 0.18]];
    for (const [sx, sz, ss] of stoneSpecs) {
        stones.add({ geometry: primitives.cylinder(1, 1, 0.055, { radialSegments: 6 }), position: v(sx, 0.20, sz), scale: v(ss, 1, ss) });
    }
    meshNode(island, '风格石板', stones.build(), lib.flat([...hexToSrgb(VISUAL_PALETTE.rockLit)] as [number, number, number, number]));

    // 参考图左前方的纯青小方块。
    const cube = new GeometryBuilder();
    cube.add({ geometry: primitives.box({ width: 0.40, height: 0.38, length: 0.40 }), position: v(0, 0.19, 0) });
    const cubeNode = meshNode(island, '风格青方块', cube.build(), lib.enamel([0.55, 0.88, 0.84, 1]));
    cubeNode.setPosition(-1.95, 0.185, 0.62);
    cubeNode.setRotationFromEuler(0, -14, 0);

    const crateSpecs: Array<[number, number, CrateVariant, number, number]> = [
        [-0.48, 0.72, 'teal', -22, 0.85],
        [1.72, 0.92, 'cream', 18, 0.78],
        [-1.78, -1.02, 'coral', 34, 0.70],
    ];
    for (let i = 0; i < crateSpecs.length; i += 1) {
        const [x, z, variant, yaw, scale] = crateSpecs[i];
        const crateNode = kit ? instantiateCrate(kit, variant) : null;
        if (crateNode) {
            crateNode.setParent(island);
            crateNode.setPosition(x, 0.18, z);
            crateNode.setRotationFromEuler(0, yaw, variant === 'teal' ? 6 : 0);
            crateNode.setScale(scale, scale, scale);
            for (const renderer of crateNode.getComponentsInChildren(MeshRenderer)) {
                renderer.setMaterial(lib.hero(), 0);
            }
        } else {
            const b = new GeometryBuilder();
            b.add({ geometry: primitives.box({ width: 0.52, height: 0.42, length: 0.52 }), position: v(0, 0.21, 0) });
            b.add({ geometry: primitives.box({ width: 0.56, height: 0.06, length: 0.56 }), position: v(0, 0.08, 0) });
            b.add({ geometry: primitives.box({ width: 0.56, height: 0.06, length: 0.56 }), position: v(0, 0.34, 0) });
            const crate = meshNode(island, `风格木箱${i}`, b.build(), lib.enamel([0.961, 0.937, 0.863, 1]));
            crate.setPosition(x, 0.18, z);
            crate.setRotationFromEuler(0, yaw, 0);
            crate.setScale(scale, scale, scale);
        }
        shadowDisc(island, lib, x, z, 0.36 * scale, 0.36 * scale, 0.11);
    }

    // 参考图前景的小水桶：青釉桶身 + 黄铜箍，给草面一个圆润的小体块。
    const bucket = new GeometryBuilder();
    bucket.add({ geometry: primitives.cylinder(0.17, 0.14, 0.26, { radialSegments: 12 }), position: v(0, 0.13, 0) });
    const bucketNode = meshNode(island, '风格水桶', bucket.build(), lib.enamel([0.55, 0.88, 0.84, 1]));
    bucketNode.setPosition(1.86, 0.185, 1.62);
    bucketNode.setScale(1.15, 1.15, 1.15);
    const bucketBands = new GeometryBuilder();
    bucketBands.add({ geometry: primitives.cylinder(0.178, 0.178, 0.035, { radialSegments: 12 }), position: v(0, 0.24, 0) });
    bucketBands.add({ geometry: primitives.cylinder(0.150, 0.150, 0.025, { radialSegments: 12 }), position: v(0, 0.045, 0) });
    const bucketBandNode = meshNode(island, '风格水桶箍', bucketBands.build(), lib.brass(1));
    bucketBandNode.setPosition(1.86, 0.185, 1.62);
    bucketBandNode.setScale(1.15, 1.15, 1.15);
    shadowDisc(island, lib, 1.86, 1.62, 0.26, 0.24, 0.12);

    // 斜靠在塔边的青色搪瓷板：参考图左侧的“拆下来的零件”叙事。
    const panel = new GeometryBuilder();
    panel.add({ geometry: primitives.box({ width: 0.62, height: 0.46, length: 0.05 }), position: v(0, 0.23, 0) });
    const panelNode = meshNode(island, '风格搪瓷板', panel.build(), lib.enamel([0.55, 0.88, 0.84, 1]));
    panelNode.setPosition(-1.10, 0.185, 1.45);
    panelNode.setRotationFromEuler(-14, 28, -8);
    const panelFrame = new GeometryBuilder();
    for (const [px, py, w, h] of [[0, 0.46, 0.64, 0.04], [0, 0.00, 0.64, 0.04], [-0.30, 0.23, 0.04, 0.44], [0.30, 0.23, 0.04, 0.44]] as Array<[number, number, number, number]>) {
        panelFrame.add({ geometry: primitives.box({ width: w, height: h, length: 0.06 }), position: v(px, py, 0) });
    }
    const panelFrameNode = meshNode(island, '风格搪瓷板框', panelFrame.build(), lib.brass(2));
    panelFrameNode.setPosition(-1.10, 0.185, 1.45);
    panelFrameNode.setRotationFromEuler(-14, 28, -8);
    shadowDisc(island, lib, -1.10, 1.45, 0.32, 0.14, 0.10);


}
