// ============================================================
// picking.js —— 颜色编码拾取（教材 3.9）
//   点击时把每个物体渲染成唯一 ID 颜色到离屏 FBO，
//   读取点击像素的颜色反查物体；选中物体橙色描边高亮
// ============================================================

const Pick = {
    fbo: null,
    colorTex: null,
    depthRB: null,
    w: 0, h: 0,
};

function initPickTarget(gl, w, h) {
    Pick.w = w; Pick.h = h;

    if (Pick.fbo) { gl.deleteFramebuffer(Pick.fbo); gl.deleteTexture(Pick.colorTex); gl.deleteRenderbuffer(Pick.depthRB); }

    const colorTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, colorTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

    const depthRB = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depthRB);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colorTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRB);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    Pick.fbo = fbo; Pick.colorTex = colorTex; Pick.depthRB = depthRB;
}

// ---- 离屏渲染 ID 颜色并读取点击处像素 → 物体 id（-1 = 未命中）----
function pickObject(gl, progPick, uPick, view, proj, x, y) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, Pick.fbo);
    gl.viewport(0, 0, Pick.w, Pick.h);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(progPick);
    gl.uniformMatrix4fv(uPick.uView, false, flatten(view));
    gl.uniformMatrix4fv(uPick.uProj, false, flatten(proj));

    objects.forEach(function (o) {
        if (!o.pickable) return;
        gl.uniform3fv(uPick.uPickColor, o.pickColor);
        const drawOne = function (posVAO, model) {
            gl.bindVertexArray(posVAO.vao);
            gl.uniformMatrix4fv(uPick.uModel, false, flatten(model));
            gl.drawElements(gl.TRIANGLES, posVAO.count, gl.UNSIGNED_SHORT, 0);
        };
        if (o.lampParts) o.lampParts.forEach(p => drawOne(p.posVAO, p.model));
        else o.models.forEach(m => drawOne(o.posVAO, m));
    });
    gl.bindVertexArray(null);

    // 读取点击像素（注意：帧缓冲 y 轴向上，需翻转）
    const px = new Uint8Array(4);
    gl.readPixels(x, Pick.h - 1 - y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    return px[0] - 1;    // pickColor.r = id + 1
}
