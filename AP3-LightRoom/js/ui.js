// ============================================================
// ui.js —— 参数面板：三分量开关、光源、阴影、选中物体材质联动
// ============================================================

const params = {
    ambOn: true, diffOn: true, specOn: true,
    dirIntensity: 1.0, dirAzimuth: -50, dirElevation: 42,
    pointIntensity: 1.2, globalAmbient: 0.35,
    shadowOn: true, shadowFov: 55, shadowNear: 1.0, shadowFar: 30,
    bias: 0.0025, pcf: true,
    blinn: false,
};

const $ = (id) => document.getElementById(id);

function initUI(canvas) {
    // ---- Phong 三分量开关 ----
    const bindChk = (id, key, cb) => {
        const el = $(id);
        el.addEventListener('change', () => { params[key] = el.checked; if (cb) cb(); });
    };
    bindChk('c-amb',  'ambOn');
    bindChk('c-diff', 'diffOn');
    bindChk('c-spec', 'specOn');
    bindChk('c-blinn', 'blinn');

    $('b-all').addEventListener('click', () => setComponents(true));
    $('b-none').addEventListener('click', () => setComponents(false));
    function setComponents(v) {
        params.ambOn = params.diffOn = params.specOn = v;
        $('c-amb').checked = $('c-diff').checked = $('c-spec').checked = v;
    }

    // ---- 光源滑条 ----
    bindSlider('s-diri', 'v-diri', v => params.dirIntensity = v, v => v.toFixed(2));
    bindSlider('s-daz',  'v-daz',  v => params.dirAzimuth = v,   v => v + '°');
    bindSlider('s-del',  'v-del',  v => params.dirElevation = v, v => v + '°');
    bindSlider('s-pli',  'v-pli',  v => params.pointIntensity = v, v => v.toFixed(2));
    bindSlider('s-ga',   'v-ga',   v => params.globalAmbient = v,  v => v.toFixed(2));

    // ---- 阴影参数 ----
    bindChk('c-shadow', 'shadowOn', updateHudShadow);
    bindChk('c-pcf', 'pcf');
    bindSlider('s-fov',  'v-fov',  v => params.shadowFov = v,    v => v + '°');
    bindSlider('s-near', 'v-near', v => params.shadowNear = v,   v => v.toFixed(1));
    bindSlider('s-far',  'v-far',  v => params.shadowFar = v,    v => v.toFixed(0));
    bindSlider('s-bias', 'v-bias', v => params.bias = v,         v => v.toFixed(4));

    // ---- 选中物体材质滑条 ----
    $('s-ma').addEventListener('input',  e => { if (selectedMat()) selectedMat().amb = +e.target.value;  $('v-ma').textContent = (+e.target.value).toFixed(2); });
    $('s-ms').addEventListener('input',  e => { if (selectedMat()) selectedMat().spec = +e.target.value; $('v-ms').textContent = (+e.target.value).toFixed(2); });
    $('s-msh').addEventListener('input', e => { if (selectedMat()) selectedMat().shininess = +e.target.value; $('v-msh').textContent = e.target.value; });
    $('p-md').addEventListener('input',  e => {
        const m = selectedMat(); if (!m || !m.diffuse) return;
        m.diffuse = hexToRgb(e.target.value);
    });
    $('s-mr').addEventListener('input',  e => { if (selectedMat()) selectedMat().reflectivity = +e.target.value; $('v-mr').textContent = (+e.target.value).toFixed(2); });

    // ---- 物体列表（点击 = 选中）----
    const list = $('obj-list');
    objects.forEach(function (o) {
        if (!o.pickable) return;
        const b = document.createElement('button');
        b.textContent = o.name;
        b.dataset.id = o.id;
        b.addEventListener('click', () => selectObject(o.id));
        list.appendChild(b);
    });
}

function bindSlider(sid, vid, setter, fmt) {
    const s = $(sid), v = $(vid);
    s.addEventListener('input', () => {
        setter(+s.value);
        v.textContent = fmt(+s.value);
    });
}

function selectedMat() {
    return selectedId >= 0 ? objects[selectedId].mat : null;
}

// ---- 拾取/列表选中后：面板切换为该物体材质 ----
function selectObject(id) {
    selectedId = id;
    const o = objects[id];
    if (!o) return;

    $('sel-name').textContent = '已选中：' + o.name;
    $('hud-sel').textContent = '选中：' + o.name;

    const isEnv = (o.kind === 'env');
    const hasColor = !!o.mat.diffuse;

    setEnabled('s-ma',  !isEnv); $('v-ma').textContent  = isEnv ? '—' : o.mat.amb.toFixed(2);
    setEnabled('p-md',  !isEnv && hasColor);
    setEnabled('s-ms',  !isEnv); $('v-ms').textContent  = isEnv ? '—' : o.mat.spec.toFixed(2);
    setEnabled('s-msh', !isEnv); $('v-msh').textContent = isEnv ? '—' : o.mat.shininess.toFixed(0);
    setEnabled('s-mr',  isEnv);  $('v-mr').textContent  = isEnv ? o.mat.reflectivity.toFixed(2) : '—';

    if (!isEnv) {
        $('s-ma').value  = o.mat.amb;
        $('s-ms').value  = o.mat.spec;
        $('s-msh').value = o.mat.shininess;
        if (hasColor) $('p-md').value = rgbToHex(o.mat.diffuse);
    } else {
        $('s-mr').value = o.mat.reflectivity;
    }

    // 物体列表高亮
    document.querySelectorAll('#obj-list button').forEach(b => {
        b.classList.toggle('active', +b.dataset.id === id);
    });
}

function setEnabled(id, on) { $(id).disabled = !on; }

function clearSelection() {
    selectedId = -1;
    $('sel-name').textContent = '（点击场景中的物体）';
    $('hud-sel').textContent = '未选中物体';
    ['s-ma', 'p-md', 's-ms', 's-msh', 's-mr'].forEach(x => setEnabled(x, false));
    ['v-ma', 'v-ms', 'v-msh', 'v-mr'].forEach(x => $(x).textContent = '—');
    document.querySelectorAll('#obj-list button').forEach(b => b.classList.remove('active'));
}

function updateHudShadow() {
    $('hud-shadow').textContent = '阴影贴图：' + (params.shadowOn ? '开' : '关');
}

// ---- 颜色工具 ----
function hexToRgb(hex) {
    return [parseInt(hex.slice(1, 3), 16) / 255,
            parseInt(hex.slice(3, 5), 16) / 255,
            parseInt(hex.slice(5, 7), 16) / 255];
}
function rgbToHex(c) {
    const h = (x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0');
    return '#' + h(c[0]) + h(c[1]) + h(c[2]);
}
