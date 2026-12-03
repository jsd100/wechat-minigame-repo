// 低模 diorama 资产包：只加载 art bundle 里的英雄件 Prefab，失败时调用方回退程序化几何。
import { Prefab, assetManager, instantiate, Node } from 'cc';

export interface DioramaAssetKit {
    island: Prefab | null;
}

/** 加载 art bundle；不存在/未导入时返回空 kit，不抛错。 */
export function loadDioramaAssets(): Promise<DioramaAssetKit> {
    return new Promise((resolve) => {
        assetManager.loadBundle('art', (err, bundle) => {
            if (err || !bundle) {
                console.warn('[magnetic] art bundle 加载失败，岛体回退程序化几何', err?.message ?? '');
                resolve({ island: null });
                return;
            }
            bundle.load('heroes/island/island', Prefab, (loadErr: Error | null, prefab: Prefab) => {
                if (loadErr || !prefab) {
                    console.warn('[magnetic] island prefab 加载失败，回退程序化几何', loadErr?.message ?? '');
                    resolve({ island: null });
                    return;
                }
                resolve({ island: prefab });
            });
        });
    });
}

/** 实例化岛体 Prefab；Prefab 自带网格与顶点色，材质在 GameBootstrap 里替换成 hero()。 */
export function instantiateIsland(kit: DioramaAssetKit): Node | null {
    if (!kit.island) return null;
    return instantiate(kit.island) as Node;
}
