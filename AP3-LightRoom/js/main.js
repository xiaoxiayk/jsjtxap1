// ============================================================
// main.js —— WebGL 2.0 初始化、纹理/立方体贴图加载、两遍渲染循环
//   每帧：① 阴影第一遍（深度→FBO） → ② 主渲染（Phong + 阴影采样）
// ============================================================

let gl, canvas;
let camera;                // 轨道相机（OrbitCamera 实例）
let progPhong, progShadow, progEnv, progPick;
let uPhong = {}, uShadow = {}, uEnv = {}, uPick = {};

const textures = {};       // 2D 纹理表
let cubeTex = null;        // 立方体环境贴图

window.onload = function () {
    canvas = document.getElementById('gl-canvas');
    gl = canvas.getContext('webgl2');
    if (!gl) {
        alert('当前浏览器不支持 WebGL 2.0，请使用新版 Chrome / Edge / Firefox / Safari。');
        return;
    }

    // ---- 着色器程序（教材配套 initShaders，从 script 标签读取源码）----
    progPhong  = initShaders(gl, 'vertex-phong',  'fragment-phong');
    progShadow = initShaders(gl, 'vertex-shadow', 'fragment-shadow');
    progEnv    = initShaders(gl, 'vertex-env',    'fragment-env');
    progPick   = initShaders(gl, 'vertex-pick',   'fragment-pick');

    uPhong = uniforms(progPhong, ['uModel', 'uView', 'uProj', 'uNormalMat',
        'uEyePos', 'uDiffuse', 'uAmbIntensity', 'uSpecIntensity', 'uShininess',
        'uUseTex', 'uEmissive', 'uTexMap',
        'uAmbOn', 'uDiffOn', 'uSpecOn', 'uGlobalAmbient',
        'uDirLightDir', 'uDirLightColor', 'uDirLightIntensity',
        'uPointLightPos', 'uPointLightColor', 'uPointLightIntensity',
        'uShadowOn', 'uShadowMap', 'uLightVP', 'uBias', 'uPcfOn',
        'uBlinn', 'uHighlight']);
    uShadow = uniforms(progShadow, ['uLightVP', 'uModel']);
    uEnv = uniforms(progEnv, ['uModel', 'uView', 'uProj', 'uNormalMat',
        'uCube', 'uEyePos', 'uTint', 'uReflectivity', 'uHighlight']);
    uPick = uniforms(progPick, ['uModel', 'uView', 'uProj', 'uPickColor']);

    // ---- 场景 / 阴影 FBO ----
    buildScene(gl, progPhong, progEnv, progShadow, textures);
    initShadowMap(gl);

    // ---- 纹理 ----
    textures.woodFloor = loadTexture('textures/wood_floor.jpg');
    textures.brick     = loadTexture('textures/brick_wall.jpg');
    textures.crate     = loadTexture('textures/crate.jpg');
    textures.marble    = loadTexture('textures/marble.jpg?v=2');
    textures.plaster   = loadTexture('textures/plaster.jpg');
    cubeTex = loadCubemap([
        'textures/cubemap_px.jpg', 'textures/cubemap_nx.jpg',
        'textures/cubemap_py.jpg', 'textures/cubemap_ny.jpg',
        'textures/cubemap_pz.jpg', 'textures/cubemap_nz.jpg',
    ]);

    // ---- 相机 / UI ----
    camera = new OrbitCamera(canvas, [0, 0.9, 0]);
    camera.onPick = onPick;
    initUI(canvas);
    clearSelection();
    updateHudShadow();

    window.addEventListener('resize', onResize);
    onResize();

    // ---- 渲染循环 ----
    function frame() {
        render();
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
};

// ============================================================
// 渲染（两遍）
// ============================================================

function render() {
    onResize();
    const aspect = canvas.width / canvas.height;
    const view = camera.viewMatrix();
    const proj = camera.projectionMatrix(aspect);
    const eye = camera.eye();
    const lightVP = lightViewProj(params);

    // ---- 第一遍：阴影深度图 ----
    if (params.shadowOn) {
        renderShadowPass(gl, progShadow, uShadow, lightVP);
    }

    // ---- 第二遍：主渲染 ----
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);            // 背面剔除：墙体外侧不可见（“剖面图”视角）
    gl.cullFace(gl.BACK);
    gl.clearColor(0.05, 0.05, 0.07, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 全局 uniform（Phong 程序）
    gl.useProgram(progPhong);
    gl.uniformMatrix4fv(uPhong.uView, false, flatten(view));
    gl.uniformMatrix4fv(uPhong.uProj, false, flatten(proj));
    gl.uniform3fv(uPhong.uGlobalAmbient,
        GLOBAL_AMBIENT.map(c => c * params.globalAmbient));
    gl.uniform1f(uPhong.uAmbOn,  params.ambOn  ? 1 : 0);
    gl.uniform1f(uPhong.uDiffOn, params.diffOn ? 1 : 0);
    gl.uniform1f(uPhong.uSpecOn, params.specOn ? 1 : 0);
    gl.uniform1f(uPhong.uBlinn,  params.blinn ? 1 : 0);

    const dir = dirLightDir(params.dirAzimuth, params.dirElevation);
    gl.uniform3fv(uPhong.uDirLightDir, dir);
    gl.uniform3fv(uPhong.uDirLightColor, DIR_LIGHT.color);
    gl.uniform1f(uPhong.uDirLightIntensity, params.dirIntensity);
    gl.uniform3fv(uPhong.uPointLightPos, POINT_LIGHT.pos);
    gl.uniform3fv(uPhong.uPointLightColor, POINT_LIGHT.color);
    gl.uniform1f(uPhong.uPointLightIntensity, params.pointIntensity);

    gl.uniform3fv(uPhong.uEyePos, eye);
    gl.uniform1f(uPhong.uShadowOn, params.shadowOn ? 1 : 0);
    gl.uniformMatrix4fv(uPhong.uLightVP, false, flatten(lightVP));
    gl.uniform1f(uPhong.uBias, params.bias);
    gl.uniform1f(uPhong.uPcfOn, params.pcf ? 1 : 0);
    gl.uniform1i(uPhong.uShadowMap, 1);          // 深度纹理绑在纹理单元 1
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, params.shadowOn ? ShadowMap.depthTex : null);
    gl.uniform1i(uPhong.uTexMap, 0);             // 物体位图纹理在单元 0

    // 物体遍历
    objects.forEach(function (o) {
        const highlight = (o.id === selectedId) ? 1.0 : 0.0;
        if (o.kind === 'env') {
            drawEnv(o, view, proj, eye, highlight);
            return;
        }
        const drawLit = function (litVAO, model) {
            gl.useProgram(progPhong);
            gl.bindVertexArray(litVAO.vao);

            // 物体位图纹理（单元 0）
            gl.activeTexture(gl.TEXTURE0);
            const tex = o.mat.tex ? textures[o.mat.tex] : null;
            gl.bindTexture(gl.TEXTURE_2D, tex || fallbackTex());
            gl.uniform1f(uPhong.uUseTex, (o.mat.tex && tex) ? 1 : 0);

            gl.uniformMatrix4fv(uPhong.uModel, false, flatten(model));
            gl.uniformMatrix3fv(uPhong.uNormalMat, false, flatten(normalMatrix(model, true)));

            gl.uniform3fv(uPhong.uDiffuse, o.mat.diffuse || [1, 1, 1]);
            gl.uniform1f(uPhong.uAmbIntensity, o.mat.amb);
            gl.uniform1f(uPhong.uSpecIntensity, o.mat.spec);
            gl.uniform1f(uPhong.uShininess, o.mat.shininess);
            gl.uniform1f(uPhong.uEmissive, o.emissive ? 1 : 0);
            gl.uniform1f(uPhong.uHighlight, highlight);

            gl.drawElements(gl.TRIANGLES, litVAO.count, gl.UNSIGNED_SHORT, 0);
        };
        if (o.lampParts) o.lampParts.forEach(p => drawLit(p.litVAO, p.model));
        else o.models.forEach(m => drawLit(o.litVAO, m));
    });

    gl.bindVertexArray(null);
}

// ---- 环境贴图物体（铬球）----
function drawEnv(o, view, proj, eye, highlight) {
    gl.useProgram(progEnv);
    gl.bindVertexArray(o.envVAO.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, cubeTex);
    gl.uniform1i(uEnv.uCube, 0);

    o.models.forEach(function (model) {
        gl.uniformMatrix4fv(uEnv.uModel, false, flatten(model));
        gl.uniformMatrix4fv(uEnv.uView, false, flatten(view));
        gl.uniformMatrix4fv(uEnv.uProj, false, flatten(proj));
        gl.uniformMatrix3fv(uEnv.uNormalMat, false, flatten(normalMatrix(model, true)));
        gl.uniform3fv(uEnv.uEyePos, eye);
        gl.uniform3fv(uEnv.uTint, o.mat.tint);
        gl.uniform1f(uEnv.uReflectivity, o.mat.reflectivity);
        gl.uniform1f(uEnv.uHighlight, highlight);
        gl.drawElements(gl.TRIANGLES, o.envVAO.count, gl.UNSIGNED_SHORT, 0);
    });
    gl.bindVertexArray(null);
}

// ============================================================
// 拾取（颜色编码，教材 3.9）
// ============================================================

function onPick(cssX, cssY) {
    const rect = canvas.getBoundingClientRect();
    // CSS 像素 → 画布后备像素（devicePixelRatio 缩放）
    const x = Math.floor((cssX) * canvas.width / rect.width);
    const y = Math.floor((cssY) * canvas.height / rect.height);
    const view = camera.viewMatrix();
    const proj = camera.projectionMatrix(canvas.width / canvas.height);
    const id = pickObject(gl, progPick, uPick, view, proj, x, y);
    if (id >= 0 && id < objects.length && objects[id].pickable) selectObject(id);
    else clearSelection();
}

// ============================================================
// 纹理加载
// ============================================================
// 关键点：图像坐标系原点在左上角，纹理 UV 原点在左下角。
// 上传前设置 UNPACK_FLIP_Y_WEBGL = true 让 WebGL 在上传时垂直翻转，
// 否则贴图会上下颠倒。详见 README。
function loadTexture(url) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
        new Uint8Array([128, 128, 128, 255]));   // 1×1 占位，加载完成前照常渲染

    const image = new Image();
    image.onload = function () {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);            // ★ 垂直翻转
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    };
    image.src = url;
    return tex;
}

// ---- 立方体环境贴图：六面顺序 +X -X +Y -Y +Z -Z；cubemap 不做 FLIP_Y ----
function loadCubemap(urls) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
    urls.forEach(function (url, i) {
        gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA,
            1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
            new Uint8Array([70, 70, 80, 255]));  // 占位
        const image = new Image();
        image.onload = function () {
            gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA,
                gl.RGBA, gl.UNSIGNED_BYTE, image);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        };
        image.src = url;
    });
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
}

// 无纹理物体的占位白纹理（避免 sampler 绑定未定义纹理）
let _fallback = null;
function fallbackTex() {
    if (_fallback) return _fallback;
    _fallback = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, _fallback);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
        new Uint8Array([255, 255, 255, 255]));
    return _fallback;
}

// ============================================================
// 工具
// ============================================================

function uniforms(prog, names) {
    const o = {};
    names.forEach(function (n) { o[n] = gl.getUniformLocation(prog, n); });
    return o;
}

function onResize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(canvas.clientWidth * dpr);
    const h = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w; canvas.height = h;
        initPickTarget(gl, w, h);     // 拾取 FBO 与画布同尺寸
    }
}
