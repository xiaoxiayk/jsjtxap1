// ============================================================
// config.js —— 场景 / 光源 / 阴影 / 材质参数集中配置（便于调整）
// ============================================================

// ---- 房间尺寸：地面 x∈[-5,5], z∈[-4,4]，墙高 3.2 ----
const ROOM = {
    halfX: 5.0,
    halfZ: 4.0,
    wallH: 3.2,
};

// ---- 全局环境光颜色（偏冷，让阴影区域不死黑）----
const GLOBAL_AMBIENT = [0.55, 0.55, 0.62];

// ---- 方向光（阳光）默认参数 ----
const DIR_LIGHT = {
    color: [1.0, 0.96, 0.88],   // 暖白阳光
    intensity: 1.0,
    azimuthDeg: -50,            // 方位角（绕 Y 轴）
    elevationDeg: 42,           // 仰角
    dist: 14,                   // 光源相机到房间中心的距离
    target: [0, 0.6, 0],        // 光源注视点（房间中心）
};

// ---- 点光源（台灯）----
const POINT_LIGHT = {
    color: [1.0, 0.82, 0.55],   // 暖黄灯光
    intensity: 1.2,
    pos: [-3.4, 1.62, 2.3],     // 灯泡位置（与灯罩模型一致）
};

// ---- 阴影贴图默认参数 ----
const SHADOW = {
    size: 1024,                 // 深度纹理分辨率
    fov: 55,
    near: 1.0,
    far: 30.0,
    bias: 0.0025,
    pcf: true,
    on: true,
};

// ---- 材质预设 ----
const MAT = {
    floor:    { diffuse: [1, 1, 1],     amb: 0.9, spec: 0.35, shininess: 24, tex: 'woodFloor' },
    backWall: { diffuse: [1, 1, 1],     amb: 1.0, spec: 0.05, shininess: 8,  tex: 'brick' },
    sideWall: { diffuse: [1, 1, 1],     amb: 1.0, spec: 0.04, shininess: 8,  tex: 'plaster' },
    table:    { diffuse: [0.80, 0.55, 0.30], amb: 0.9, spec: 0.35, shininess: 30, tex: null },
    crate:    { diffuse: [1, 1, 1],     amb: 0.9, spec: 0.10, shininess: 12, tex: 'crate' },
    pedestal: { diffuse: [1, 1, 1],     amb: 0.9, spec: 0.45, shininess: 40, tex: 'marble' },
    redBall:  { diffuse: [0.86, 0.18, 0.16], amb: 0.9, spec: 0.9, shininess: 64, tex: null },
    chrome:   { tint: [0.72, 0.74, 0.78], reflectivity: 0.88 },   // 环境贴图物体
    lamp:     { diffuse: [0.30, 0.30, 0.34], amb: 1.0, spec: 0.5, shininess: 48, tex: null },
    bulb:     { diffuse: [1.0, 0.93, 0.72], amb: 1.0, spec: 0.0, shininess: 1,  tex: null, emissive: true },
    tableBall:{ diffuse: [0.15, 0.45, 0.90], amb: 0.9, spec: 0.8, shininess: 72, tex: null },
};
