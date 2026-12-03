// 视觉语言唯一色板：低模粉彩 diorama。
// 只放纯数据，不 import cc；运行时材质与 Blender 脚本都以这里为准。
export const VISUAL_PALETTE = {
    skyTop: '#9DD2DD',
    skyHorizon: '#EBF1E3',
    cloudLit: '#F7F5E5',
    cloudShade: '#DCE8DD',
    grassLit: '#B6CF62',
    grassMid: '#A7B74A',
    grassShade: '#86965C',
    grassDeep: '#575A32',
    rockLit: '#C9A96E',
    rockMid: '#AC8D59',
    rockShade: '#987443',
    tealLit: '#79CEC0',
    tealDeep: '#1B6565',
    creamGold: '#FAE3A2',
    brassGold: '#E9B85C',
    woodBrown: '#AB7C35',
    fog: '#F5F7EB',
    ink: '#2E3A38',
    coral: '#E07A5F',
} as const;

export type PaletteKey = keyof typeof VISUAL_PALETTE;

export const PALETTE_USAGE: Record<PaletteKey, string> = {
    skyTop: '天空球上半',
    skyHorizon: '天空球下半与雾带',
    cloudLit: '云顶、鸟、最亮高光',
    cloudShade: '云底、远云',
    grassLit: '草顶受光面',
    grassMid: '草顶中间调',
    grassShade: '草坡背光、灌木底',
    grassDeep: '缝隙、草根，少量',
    rockLit: '崖壁最上层受光',
    rockMid: '崖壁中层',
    rockShade: '崖壁下层、岛底',
    tealLit: '塔面板、根须、磁力',
    tealDeep: '灌木、深色门洞',
    creamGold: '塔檐、浅金装饰',
    brassGold: '屋顶、齿轮，哑光不反光',
    woodBrown: '木箱、木桶、木板',
    fog: '雾、远岛',
    ink: '只用于 UI 文字，不用于 3D',
    coral: '只用于危险/倒计时 UI，不上岛',
};
