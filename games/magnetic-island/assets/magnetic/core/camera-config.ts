// 相机取景契约：长焦 diorama，任意 yaw 下同一套构图规则。
// 实际相机仍由 CameraRig 实现；这里只放可测试的数值。
export const CAMERA_CONFIG = {
    fovDeg: 43,
    pitchDeg: 25,
    framingScale: 1.25,
    islandWidthRatio: 0.70,
} as const;
