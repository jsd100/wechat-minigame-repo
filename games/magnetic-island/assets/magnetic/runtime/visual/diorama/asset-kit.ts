// 低模 diorama 资产包：只加载 art bundle 里的英雄件 Prefab，失败时调用方回退程序化几何。
import { Prefab, assetManager, instantiate, MeshRenderer, Node } from 'cc';

const emptyKit = (): DioramaAssetKit => ({
    island: null, tower: null, gear: null, crateCream: null, crateTeal: null, crateCoral: null, cloudA: null, cloudB: null, farIsland: null,
});

export interface DioramaAssetKit {
    island: Prefab | null;
    tower: Prefab | null;
    gear: Prefab | null;
    crateCream: Prefab | null;
    crateTeal: Prefab | null;
    crateCoral: Prefab | null;
    cloudA: Prefab | null;
    cloudB: Prefab | null;
    farIsland: Prefab | null;
}

/** 加载 art bundle；不存在/未导入时返回空 kit，不抛错。 */
export function loadDioramaAssets(): Promise<DioramaAssetKit> {
    return new Promise((resolve) => {
        assetManager.loadBundle('art', (err, bundle) => {
            if (err || !bundle) {
                console.warn('[magnetic] art bundle 加载失败，岛体回退程序化几何', err?.message ?? '');
                resolve(emptyKit());
                return;
            }
            const loadPrefab = (path: string): Promise<Prefab | null> => new Promise((done) => {
                bundle.load(path, Prefab, (loadErr: Error | null, prefab: Prefab) => {
                    if (loadErr || !prefab) {
                        console.warn(`[magnetic] ${path} prefab 加载失败，回退程序化几何`, loadErr?.message ?? '');
                        done(null);
                        return;
                    }
                    done(prefab);
                });
            });
            Promise.all([
                loadPrefab('heroes/island/island'),
                loadPrefab('heroes/tower/tower'),
                loadPrefab('heroes/gear/gear'),
                loadPrefab('heroes/crate-cream/crate-cream'),
                loadPrefab('heroes/crate-teal/crate-teal'),
                loadPrefab('heroes/crate-coral/crate-coral'),
                loadPrefab('heroes/cloud-a/cloud-a'),
                loadPrefab('heroes/cloud-b/cloud-b'),
                loadPrefab('heroes/far-island/far-island'),
            ]).then(([island, tower, gear, crateCream, crateTeal, crateCoral, cloudA, cloudB, farIsland]) => {
                resolve({ island, tower, gear, crateCream, crateTeal, crateCoral, cloudA, cloudB, farIsland });
            });
        });
    });
}

/** 实例化岛体 Prefab；Prefab 自带网格与顶点色，材质在 GameBootstrap 里替换成 hero()。 */
export function instantiateIsland(kit: DioramaAssetKit): Node | null {
    if (!kit.island) return null;
    return instantiate(kit.island) as Node;
}

/** 实例化塔 Prefab；顶点色已含黄铜/奶油/青搪瓷，材质用 hero() 即可。 */
export function instantiateTower(kit: DioramaAssetKit): Node | null {
    if (!kit.tower) return null;
    return instantiate(kit.tower) as Node;
}

export function instantiateGear(kit: DioramaAssetKit): Node | null {
    if (!kit.gear) return null;
    return instantiate(kit.gear) as Node;
}

export type CrateVariant = 'cream' | 'teal' | 'coral';

export function instantiateCrate(kit: DioramaAssetKit, variant: CrateVariant): Node | null {
    const prefab = variant === 'cream' ? kit.crateCream : variant === 'teal' ? kit.crateTeal : kit.crateCoral;
    if (!prefab) return null;
    return instantiate(prefab) as Node;
}

export function applyHeroMaterial(root: Node, material: unknown): void {
    for (const renderer of root.getComponentsInChildren(MeshRenderer)) {
        renderer.setMaterial(material as never, 0);
    }
}

export type CloudVariant = 'a' | 'b';

export function instantiateCloud(kit: DioramaAssetKit, variant: CloudVariant): Node | null {
    const prefab = variant === 'a' ? kit.cloudA : kit.cloudB;
    if (!prefab) return null;
    return instantiate(prefab) as Node;
}

export function instantiateFarIsland(kit: DioramaAssetKit): Node | null {
    if (!kit.farIsland) return null;
    return instantiate(kit.farIsland) as Node;
}
