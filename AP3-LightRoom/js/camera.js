// ============================================================
// camera.js —— 轨道相机：拖拽旋转、滚轮缩放、点击拾取判定
//   投影/视图矩阵复用教材工具库 MV.js 的 perspective / lookAt
// ============================================================

class OrbitCamera {
    constructor(canvas, target) {
        this.canvas = canvas;
        this.target = target;             // 注视点
        this.yaw = -14 * Math.PI / 180;   // 水平角
        this.pitch = 14 * Math.PI / 180;  // 俯仰角
        this.dist = 6.0;                  // 相机到注视点距离（前方无墙，可稍越界）
        this.fov = 58;                    // 垂直视场角（度）

        this.dragging = false;
        this.moved = false;               // 拖动幅度超过阈值 → 非点击
        this.lastX = 0; this.lastY = 0;
        this.onPick = null;               // 单击回调（picking.js 注册）

        canvas.addEventListener('mousedown', e => this._down(e));
        window.addEventListener('mousemove', e => this._move(e));
        window.addEventListener('mouseup',   e => this._up(e));
        canvas.addEventListener('wheel', e => this._wheel(e), { passive: false });
        canvas.addEventListener('touchstart', e => this._touchDown(e), { passive: false });
        canvas.addEventListener('touchmove',  e => this._touchMove(e), { passive: false });
    }

    _down(e) {
        this.dragging = true;
        this.moved = false;
        this.lastX = e.clientX; this.lastY = e.clientY;
    }

    _move(e) {
        if (!this.dragging) return;
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        if (Math.abs(dx) + Math.abs(dy) > 4) this.moved = true;
        this.yaw   += dx * 0.008;
        this.pitch += dy * 0.006;
        this.pitch = Math.max(4 * Math.PI / 180, Math.min(80 * Math.PI / 180, this.pitch));
        this.lastX = e.clientX; this.lastY = e.clientY;
    }

    _up(e) {
        if (this.dragging && !this.moved && this.onPick) {
            const rect = this.canvas.getBoundingClientRect();
            this.onPick(e.clientX - rect.left, e.clientY - rect.top);
        }
        this.dragging = false;
    }

    _wheel(e) {
        e.preventDefault();
        this.dist *= (e.deltaY > 0) ? 1.09 : 0.92;
        this.dist = Math.max(2.5, Math.min(22, this.dist));
    }

    _touchDown(e) {
        if (e.touches.length !== 1) return;
        e.preventDefault();
        this.dragging = true; this.moved = false;
        this.lastX = e.touches[0].clientX; this.lastY = e.touches[0].clientY;
    }

    _touchMove(e) {
        if (!this.dragging || e.touches.length !== 1) return;
        e.preventDefault();
        const t = e.touches[0];
        const dx = t.clientX - this.lastX, dy = t.clientY - this.lastY;
        if (Math.abs(dx) + Math.abs(dy) > 4) this.moved = true;
        this.yaw   += dx * 0.008;
        this.pitch = Math.max(4 * Math.PI / 180, Math.min(80 * Math.PI / 180, this.pitch + dy * 0.006));
        this.lastX = t.clientX; this.lastY = t.clientY;
    }

    eye() {
        const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
        const cy = Math.cos(this.yaw),   sy = Math.sin(this.yaw);
        return [
            this.target[0] + this.dist * cp * sy,
            this.target[1] + this.dist * sp,
            this.target[2] + this.dist * cp * cy,
        ];
    }

    viewMatrix() {
        return lookAt(this.eye(), this.target, [0, 1, 0]);   // MV.js
    }

    projectionMatrix(aspect) {
        return perspective(this.fov, aspect, 0.1, 100);      // MV.js
    }
}

// ---- 小向量工具（非变异，避免共享向量被原地改写）----
function vecSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross3(a, b) {
    return [a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0]];
}
function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function norm3(a) {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
}
