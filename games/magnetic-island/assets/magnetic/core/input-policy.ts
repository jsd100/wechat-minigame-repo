// 输入分层契约：单指手势的意图判定，优先级 零件 > 连接点 > 旋转（Review Focus #1）。

export type GestureHit = 'part' | 'connection' | 'none';
export type GestureIntent = 'drag-part' | 'tap-connection' | 'rotate';

export function resolveGesture(hit: GestureHit): GestureIntent {
    if (hit === 'part') return 'drag-part';
    if (hit === 'connection') return 'tap-connection';
    return 'rotate';
}
