// ============================================================
// shadows.js —— 阴影贴图（教材 Ch8.8，两遍渲染）
//   第一遍：从光源视角把整个场景深度渲染进 FBO 的深度纹理
//   第二遍：主渲染时片元变换到光源 NDC 与深度图比较，决定是否在阴影中
// ============================================================

const ShadowMap = {
    fbo: null,
    depthTex: null,
    size: SHADOW.size,
};

function initShadowMap(gl) {
    const size = ShadowMap.size;

    // 深度纹理（DEPTH_COMPONENT24，手动比较深度值）
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0,
                  gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // 帧缓冲：只挂深度附件，不写颜色
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        alert('阴影 FBO 创建失败');
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    ShadowMap.fbo = fbo;
    ShadowMap.depthTex = tex;
}

// ---- 第一遍渲染：输出场景深度到光源深度纹理 ----
function renderShadowPass(gl, progShadow, u, lightVP) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, ShadowMap.fbo);
    gl.viewport(0, 0, ShadowMap.size, ShadowMap.size);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    // 正面剔除渲染深度，减轻自阴影痤疮（斜面厚度不可见）
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.useProgram(progShadow);
    gl.uniformMatrix4fv(u.uLightVP, false, flatten(lightVP));

    objects.forEach(function (o) {
        if (!o.casts) return;
        const drawOne = function (posVAO, model) {
            gl.bindVertexArray(posVAO.vao);
            gl.uniformMatrix4fv(u.uModel, false, flatten(model));
            gl.drawElements(gl.TRIANGLES, posVAO.count, gl.UNSIGNED_SHORT, 0);
        };
        if (o.lampParts) o.lampParts.forEach(p => drawOne(p.posVAO, p.model));
        else o.models.forEach(m => drawOne(o.posVAO, m));
    });

    gl.bindVertexArray(null);
    gl.disable(gl.CULL_FACE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
