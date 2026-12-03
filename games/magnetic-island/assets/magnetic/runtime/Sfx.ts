// 音效：六个程序合成的小 WAV（见 tools/gen-sfx.py），懒加载，缺文件时静默降级。
import { AudioClip, AudioSource, Node, resources } from 'cc';

const NAMES = ['tick', 'whoosh', 'snap', 'clank', 'roll', 'chord'] as const;
export type SfxName = typeof NAMES[number];

export class Sfx {
    /** 总开关：首页“音效 关”后静音，不卸载资源。 */
    static enabled = true;

    private readonly source: AudioSource;
    private readonly clips = new Map<string, AudioClip>();

    private constructor(source: AudioSource) {
        this.source = source;
    }

    /** 挂在常驻节点上；音效是异步加载的，没加载完的那一声会被跳过，不阻塞玩法。 */
    static load(node: Node): Sfx {
        const source = node.addComponent(AudioSource);
        const sfx = new Sfx(source);
        for (const name of NAMES) {
            resources.load(`magnetic-sfx/${name}`, AudioClip, (err: Error | null, clip: AudioClip) => {
                if (!err && clip) sfx.clips.set(name, clip);
            });
        }
        return sfx;
    }

    play(name: SfxName, volume = 0.8): void {
        if (!Sfx.enabled) return;
        const clip = this.clips.get(name);
        if (!clip) return;
        try { this.source.playOneShot(clip, volume); } catch { /* 音频设备异常不影响玩法 */ }
    }

    get ready(): boolean { return this.clips.size > 0; }
}
