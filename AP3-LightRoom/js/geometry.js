// ============================================================
// geometry.js —— 参数化几何数据生成与 VAO 构建
//   盒子（6 面独立法线 + UV）、地面/墙面平面、UV 球、圆柱、圆台灯罩
// ============================================================

// ---- 盒子：中心在原点，尺寸 w×h×d，六个面各自独立法线，每面 UV 覆盖 [0,1]²
//      （UV 展开示意见 README：十字形展开，六面共用同一张木箱贴图）----
function createBoxData(w, h, d) {
    const x = w / 2, y = h / 2, z = d / 2;
    // 每面：4 顶点（位置, 法线, UV）+ 两三角形索引
    const faces = [
        // +X 右面
        { n: [1, 0, 0],  v: [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]] },
        // -X 左面
        { n: [-1, 0, 0], v: [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]] },
        // +Y 顶面
        { n: [0, 1, 0],  v: [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]] },
        // -Y 底面
        { n: [0, -1, 0], v: [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]] },
        // +Z 前面
        { n: [0, 0, 1],  v: [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]] },
        // -Z 后面
        { n: [0, 0, -1], v: [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]] },
    ];
    const positions = [], normals = [], texCoords = [], indices = [];
    const quadUV = [[0, 0], [1, 0], [1, 1], [0, 1]];
    faces.forEach(function (f, fi) {
        const base = fi * 4;
        for (let i = 0; i < 4; ++i) {
            positions.push(f.v[i][0], f.v[i][1], f.v[i][2]);
            normals.push(f.n[0], f.n[1], f.n[2]);
            texCoords.push(quadUV[i][0], quadUV[i][1]);
        }
        indices.push(base, base + 1, base + 2,  base, base + 2, base + 3);
    });
    return { positions, normals, texCoords, indices };
}

// ---- XZ 平面：以原点为中心，w×d，法线 +Y；UV 分别沿两个方向平铺 ----
function createPlaneData(w, d, ru, rv) {
    const s = w / 2, t = d / 2;
    return {
        positions: [-s, 0, -t,  s, 0, -t,  s, 0, t,  -s, 0, t],
        normals:   [0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0],
        texCoords: [0, 0,  ru, 0,  ru, rv,  0, rv],
        indices: [0, 2, 1,  0, 3, 2],      // 从 +Y 上方看逆时针（正面）
    };
}

// ---- 竖直墙面平面：宽 w 高 h，法线 +Z；UV 分别沿宽/高平铺 ----
function createWallData(w, h, ru, rv) {
    const x = w / 2, y = h / 2;
    return {
        positions: [-x, -y, 0,  x, -y, 0,  x, y, 0,  -x, y, 0],
        normals:   [0, 0, 1,  0, 0, 1,  0, 0, 1,  0, 0, 1],
        texCoords: [0, 0,  ru, 0,  ru, rv,  0, rv],
        indices: [0, 1, 2,  0, 2, 3],      // 从 +Z 前方看逆时针（正面）
    };
}

// ---- UV 球体（与 AP2 相同的参数化方式）----
function createSphereData(stacks, slices) {
    const positions = [], normals = [], texCoords = [], indices = [];
    for (let i = 0; i <= stacks; ++i) {
        const theta = i * Math.PI / stacks;
        const sinT = Math.sin(theta), cosT = Math.cos(theta);
        for (let j = 0; j <= slices; ++j) {
            const phi = j * 2 * Math.PI / slices;
            const x = sinT * Math.cos(phi), y = cosT, z = sinT * Math.sin(phi);
            positions.push(x, y, z);
            normals.push(x, y, z);
            texCoords.push(j / slices, 1 - i / stacks);
        }
    }
    for (let i = 0; i < stacks; ++i) {
        for (let j = 0; j < slices; ++j) {
            const a = i * (slices + 1) + j;
            const b = a + slices + 1;
            indices.push(a + 1, b, a,  a + 1, b + 1, b);   // 从外部看逆时针（正面）
        }
    }
    return { positions, normals, texCoords, indices };
}

// ---- 圆柱：沿局部 Y 轴，半径 r 高 h（中心在原点），侧面 + 上下底盖 ----
//      侧面 UV：u 沿圆周 [0,1]，v 沿高度 [0,1]；顶/底盖 UV 用圆盘投影
function createCylinderData(r, h, slices) {
    const positions = [], normals = [], texCoords = [], indices = [];
    const half = h / 2;
    // 侧面
    for (let j = 0; j <= slices; ++j) {
        const a = j * 2 * Math.PI / slices;
        const c = Math.cos(a), s = Math.sin(a);
        positions.push(r * c, -half, r * s,  r * c, half, r * s);
        normals.push(c, 0, s,  c, 0, s);
        texCoords.push(j / slices, 0,  j / slices, 1);
    }
    for (let j = 0; j < slices; ++j) {
        const a = 2 * j, b = a + 1;
        // 四边形 = (bottom_j, top_j, bottom_{j+1}, top_{j+1})；第二个三角形用 b+2（top_{j+1}）
        indices.push(a, b, a + 2,  b, b + 2, a + 2);
    }
    // 顶盖 / 底盖
    [[half, 1], [-half, -1]].forEach(function (cap) {
        const cy = cap[0], dir = cap[1];
        const base = positions.length / 3;
        positions.push(0, cy, 0);                       // 圆心
        normals.push(0, dir, 0);
        texCoords.push(0.5, 0.5);
        for (let j = 0; j <= slices; ++j) {
            const a = j * 2 * Math.PI / slices;
            const c = Math.cos(a), s = Math.sin(a);
            positions.push(r * c, cy, r * s);
            normals.push(0, dir, 0);
            texCoords.push(0.5 + 0.5 * c * dir, 0.5 + 0.5 * s * dir);
        }
        for (let j = 0; j < slices; ++j) {
            if (dir > 0) indices.push(base, base + 2 + j, base + 1 + j);   // 顶盖：+Y 侧逆时针
            else         indices.push(base, base + 1 + j, base + 2 + j);   // 底盖：-Y 侧逆时针
        }
    });
    return { positions, normals, texCoords, indices };
}

// ---- 圆锥台灯罩：上小下大（rTop→rBottom），开口朝下，侧面光照 ----
function createLampShadeData(rTop, rBottom, h, slices) {
    const positions = [], normals = [], texCoords = [], indices = [];
    const half = h / 2;
    const slope = (rBottom - rTop) / h;                 // 母线斜率
    const len = Math.sqrt(1 + slope * slope);
    for (let j = 0; j <= slices; ++j) {
        const a = j * 2 * Math.PI / slices;
        const c = Math.cos(a), s = Math.sin(a);
        positions.push(rTop * c, half, rTop * s,  rBottom * c, -half, rBottom * s);
        // 圆锥侧面外法线 = normalize([c, slope, s])
        normals.push(c / len, slope / len, s / len,
                     c / len, slope / len, s / len);
        texCoords.push(j / slices, 0,  j / slices, 1);
    }
    for (let j = 0; j < slices; ++j) {
        const a = 2 * j, b = a + 1;
        // 顶点序：a=top_j, b=bottom_j, a+2=top_{j+1}, b+2=bottom_{j+1}；从外部看逆时针
        indices.push(a + 2, b, a,  a + 2, b + 2, b);
    }
    return { positions, normals, texCoords, indices };
}

// ---- 几何合并：把多个几何按平移偏移拼成一个网格（桌子 = 桌面 + 4 桌腿）----
function mergeGeoms(parts) {
    const out = { positions: [], normals: [], texCoords: [], indices: [] };
    parts.forEach(function (p) {
        const g = p.geom, o = p.offset, base = out.positions.length / 3;
        for (let i = 0; i < g.positions.length; i += 3) {
            out.positions.push(g.positions[i] + o[0], g.positions[i + 1] + o[1], g.positions[i + 2] + o[2]);
            out.normals.push(g.normals[i], g.normals[i + 1], g.normals[i + 2]);
        }
        for (let i = 0; i < g.texCoords.length; ++i) out.texCoords.push(g.texCoords[i]);
        for (let i = 0; i < g.indices.length; ++i) out.indices.push(g.indices[i] + base);
    });
    return out;
}

// ---- 桌子：桌面 + 4 条桌腿（整体一个物体、一个 draw call）----
function createTableData(topW, topD, topH, legH, legW) {
    const parts = [
        { geom: createBoxData(topW, 0.07, topD), offset: [0, legH + 0.035, 0] },
    ];
    const sx = topW / 2 - legW * 0.7, sz = topD / 2 - legW * 0.7;
    [[-sx, -sz], [sx, -sz], [-sx, sz], [sx, sz]].forEach(function (c) {
        parts.push({ geom: createBoxData(legW, legH, legW), offset: [c[0], legH / 2, c[1]] });
    });
    return mergeGeoms(parts);
}

// ============================================================
// VAO 构建工具
// ============================================================

function buildLitVAO(gl, prog, geom) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    bufferAttrib(gl, prog, 'aPosition', new Float32Array(geom.positions), 3);
    bufferAttrib(gl, prog, 'aNormal',   new Float32Array(geom.normals),   3);
    bufferAttrib(gl, prog, 'aTexCoord', new Float32Array(geom.texCoords), 2);
    const idx = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(geom.indices), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: geom.indices.length };
}

// 环境贴图物体不需要 UV（cubemap 按反射向量采样）
function buildEnvVAO(gl, prog, geom) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    bufferAttrib(gl, prog, 'aPosition', new Float32Array(geom.positions), 3);
    bufferAttrib(gl, prog, 'aNormal',   new Float32Array(geom.normals),   3);
    const idx = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(geom.indices), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: geom.indices.length };
}

// 拾取 / 阴影程序只需位置（无光照、无 UV）
function buildPickVAO(gl, prog, geom) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    bufferAttrib(gl, prog, 'aPosition', new Float32Array(geom.positions), 3);
    const idx = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(geom.indices), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: geom.indices.length };
}

function bufferAttrib(gl, prog, name, data, size) {
    const loc = gl.getAttribLocation(prog, name);
    if (loc < 0) throw new Error('attribute 不存在: ' + name);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
}
