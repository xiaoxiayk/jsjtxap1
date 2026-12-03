// ============================================================
// scene.js —— 场景搭建：房间 + 物体表（几何 / 模型矩阵 / 材质 / 阴影参与性）
//   每个物体 = 一个拾取单元；models 为模型矩阵数组（一个物体可由多个部件组成）
// ============================================================

let objects = [];          // 场景物体表
let selectedId = -1;       // 当前拾取的物体 id

// ---- 场景初始化：构建几何、VAO 与物体表 ----
function buildScene(gl, progPhong, progEnv, progShadow, textures) {
    const G = {};   // 几何缓存（同一几何被多个物体复用）

    G.floor    = createPlaneData(10, 8, 6, 4.8);
    G.wallBack = createWallData(10, ROOM.wallH, 3.2, 1.0);
    G.wallSide = createWallData(8, ROOM.wallH, 2.6, 1.0);
    G.table    = createTableData(1.6, 1.0, 0, 0.72, 0.08);
    G.crate    = createBoxData(0.7, 0.7, 0.7);
    G.cyl      = createCylinderData(1, 1, 48);          // 单位圆柱：缩放成基座/灯柱/灯座
    G.shade    = createLampShadeData(0.16, 0.34, 0.34, 48);
    G.sphere   = createSphereData(32, 48);              // 单位球：缩放成铬球/彩球/灯泡

    // 每个几何生成两套 VAO：受光程序用（位置+法线+UV）、深度/拾取程序用（仅位置，location 0）
    const litVAOs = {}, posVAOs = {};
    for (const key in G) {
        litVAOs[key] = buildLitVAO(gl, progPhong, G[key]);
        posVAOs[key] = buildPickVAO(gl, progShadow, G[key]);
    }
    const envSphereVAO = buildEnvVAO(gl, progEnv, G.sphere);

    const T = translate, R = rotate, S = scalem;
    const MY = (deg) => rotate(deg, [0, 1, 0]);

    // 物体表：kind = lit（Phong）/ env（环境贴图）
    const defs = [
        { name: '木地板', key: 'floor',    kind: 'lit', geo: 'floor',
          mat: MAT.floor, casts: false,
          models: [T(0, 0, 0)] },
        { name: '砖墙',   key: 'backWall', kind: 'lit', geo: 'wallBack',
          mat: MAT.backWall, casts: false,
          models: [T(0, ROOM.wallH / 2, -ROOM.halfZ)] },
        { name: '左墙',   key: 'leftWall', kind: 'lit', geo: 'wallSide',
          mat: MAT.sideWall, casts: false,
          models: [mult(T(-ROOM.halfX, ROOM.wallH / 2, 0), R(90, [0, 1, 0]))] },
        { name: '右墙',   key: 'rightWall', kind: 'lit', geo: 'wallSide',
          mat: MAT.sideWall, casts: false,
          models: [mult(T(ROOM.halfX, ROOM.wallH / 2, 0), R(-90, [0, 1, 0]))] },
        { name: '木桌',   key: 'table',    kind: 'lit', geo: 'table',
          mat: MAT.table, casts: true,
          models: [mult(T(-1.5, 0, 0.3), MY(12))] },
        { name: '木箱',   key: 'crate',    kind: 'lit', geo: 'crate',
          mat: MAT.crate, casts: true,
          models: [mult(T(1.9, 0.35, -1.1), MY(22))] },
        { name: '大理石基座', key: 'pedestal', kind: 'lit', geo: 'cyl',
          mat: MAT.pedestal, casts: true,
          models: [mult(T(1.6, 0.45, 1.4), S(0.35, 0.9, 0.35))] },
        { name: '铬球（环境贴图）', key: 'chrome', kind: 'env', geo: 'sphere',
          mat: MAT.chrome, casts: true,
          models: [mult(T(1.6, 1.22, 1.4), S(0.32, 0.32, 0.32))] },
        { name: '红球',   key: 'redBall',  kind: 'lit', geo: 'sphere',
          mat: MAT.redBall, casts: true,
          models: [mult(T(-1.3, 1.005, 0.35), S(0.215, 0.215, 0.215))] },
        { name: '蓝球',   key: 'blueBall', kind: 'lit', geo: 'sphere',
          mat: MAT.tableBall, casts: true,
          models: [mult(T(-1.85, 0.97, 0.55), S(0.18, 0.18, 0.18))] },
        { name: '落地灯', key: 'lamp',     kind: 'lit', geo: null,
          mat: MAT.lamp, casts: true,      // 底座 + 灯柱 + 灯罩 三部件，灯泡单独自发光
          models: [
              mult(T(-3.4, 0.04, 2.3), S(0.28, 0.08, 0.28)),           // 底座
              mult(T(-3.4, 0.80, 2.3), S(0.035, 1.52, 0.035)),         // 灯柱
              mult(T(-3.4, 1.68, 2.3), S(1, 1, 1)),                    // 灯罩（自身几何带尺寸）
          ] },
        { name: '灯泡',   key: 'bulb',     kind: 'lit', geo: 'sphere',
          mat: MAT.bulb, casts: false, emissive: true, pickable: false,
          models: [mult(T(-3.4, 1.60, 2.3), S(0.09, 0.09, 0.09))] },
    ];

    objects = defs.map(function (d, i) {
        return {
            id: i,
            name: d.name,
            key: d.key,
            kind: d.kind,
            litVAO: litVAOs[d.geo] || null,     // 灯罩几何在 defs 里 geo 为 null → lamp 专用
            envVAO: d.kind === 'env' ? envSphereVAO : null,
            posVAO: posVAOs[d.geo] || null,
            mat: d.mat,
            emissive: !!d.emissive,
            pickable: d.pickable !== false,
            casts: d.casts,
            models: d.models,
            pickColor: [(i + 1) / 255, 0, 0],   // 颜色编码：R 通道存 id+1，0 为无物体
        };
    });

    // 落地灯的三个部件共用灯罩之外的两个圆柱几何 + 灯罩几何：
    // 单独为其构建 lit/pos VAO（geo=null 时在上面取到 null，这里补齐）
    const lampObj = objects.find(o => o.key === 'lamp');
    lampObj.lampParts = [
        { litVAO: litVAOs.cyl,   posVAO: posVAOs.cyl,   model: lampObj.models[0] },
        { litVAO: litVAOs.cyl,   posVAO: posVAOs.cyl,   model: lampObj.models[1] },
        { litVAO: litVAOs.shade, posVAO: posVAOs.shade, model: lampObj.models[2] },
    ];

    return objects;
}

// ---- 方向光方向：由方位角/仰角求"光传播方向"（已归一化）----
function dirLightDir(azimuthDeg, elevationDeg) {
    const az = azimuthDeg * Math.PI / 180, el = elevationDeg * Math.PI / 180;
    const L = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
    return [-L[0], -L[1], -L[2]];        // 传播方向 = 指向表面
}

// ---- 光源相机矩阵：位于 target + L*dist，看向 target ----
function lightViewProj(params) {
    const dir = dirLightDir(params.dirAzimuth, params.dirElevation);
    const eye = [DIR_LIGHT.target[0] - dir[0] * DIR_LIGHT.dist,
                 DIR_LIGHT.target[1] - dir[1] * DIR_LIGHT.dist,
                 DIR_LIGHT.target[2] - dir[2] * DIR_LIGHT.dist];
    return mult(perspective(params.shadowFov, 1.0, params.shadowNear, params.shadowFar),
                lookAt(eye, DIR_LIGHT.target, [0, 1, 0]));
}
