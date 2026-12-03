# AP3 · 光照与纹理场景（光照与纹理房间）

> 课程：计算机图形学应用 · 作业 AP3
> 姓名：杨灿 · 学号：2406100425 · 班级：软件 242
>
> 运行方式：在项目根目录启动任意静态服务器（如 `python3 -m http.server 8765`），
> 浏览器打开 `http://localhost:8765/index.html`（需支持 WebGL 2.0 的 Chrome / Edge / Firefox）。
> 直接双击 index.html 会因 CORS 无法加载纹理与着色器，必须走 http。

---

## 一、功能对照表

| 作业要求 | 实现 | 关键代码 |
| --- | --- | --- |
| 房间场景 ≥ 5 物体 + 方向光/点光 + 地面接影 | 木地板、三面墙、木桌、木箱、大理石基座、铬球、红/蓝球、落地灯（灯座/灯柱/灯罩/灯泡）共 12 个物体；方向光 + 点光（带距离衰减） | `js/scene.js`、`js/config.js` |
| 手写 Phong 着色器，4 个参数以 uniform 暴露并可实时调节 | 环境光强度 `uAmbIntensity`、漫反射颜色 `uDiffuse`、镜面强度 `uSpecIntensity`、高光指数 `uShininess`，滑条实时联动 | `index.html`（fragment-phong）、`js/ui.js` |
| 三分量（环境/漫反射/镜面）独立开关 | `uAmbOn / uDiffOn / uSpecOn` 三个 uniform，面板复选框即改即生效 | `index.html`、`js/ui.js` |
| 位图纹理 + UV 坐标 + 片元采样 | `texImage2D` 上传木地板/砖墙/木箱/大理石/灰泥 5 张位图，顶点携带 UV，片元 `texture(uTexMap, vUV)` 采样 | `js/main.js`（loadTexture）、`index.html` |
| 立方体贴图环境贴图（高反射物体） | 铬球：6 张 cubemap 组成室内环境，片元按 `reflect(-V, N)` 采样 `texture(uEnvMap, R)`，带 Fresnel 混合 | `index.html`（vertex-env / fragment-env）、`js/main.js`（loadCubemap） |
| 阴影贴图（FBO 两遍渲染，参数可调） | 第一遍从光源渲染深度到 FBO；第二遍投影比较生成 0/1 阴影因子；阴影相机 FOV / Near / Far / Bias / PCF 全部可调 | `js/shadows.js`、`index.html`（vertex-shadow / fragment-shadow） |
| 颜色编码拾取 + 高亮 + 材质面板联动 | 第三套着色器把 id+1 编码进 RGB 渲染到拾取 FBO，`readPixels` 反解 id；选中物体橙色描边，面板绑定该物体材质参数 | `js/picking.js`、`index.html`（vertex-pick / fragment-pick）、`js/ui.js` |
| 扩展 E3：Blinn–Phong 切换 | 面板复选框切换 Phong / Blinn–Phong（半程向量 H），对比见 `screenshots/blinn_phong.png` 与 `blinn_blinn.png` | `index.html`（fragment-phong 的 `uBlinn` 分支） |

操作说明：左键点击拾取物体 · 拖拽旋转视角 · 滚轮缩放 · 右侧面板实时调节全部参数。

---

## 二、纹理与 UV 数据流

### 2.1 纹理数据流（位图 → 片元）

```
 JPG 文件（textures/*.jpg）
   │ new Image() 异步加载
   ▼
 gl.createTexture() + texImage2D(gl.TEXTURE_2D, …, image)
   │ 设置 WRAP（地板/墙面 REPEAT 平铺）与 MIN/MAG FILTER（MIPMAP）
   ▼
 GPU 纹理单元 texture unit 0 ── uniform sampler2D uTexMap
                                    │
 顶点着色器：aTexCoord ─► vUV （varying 插值）
                                    │
 片元着色器：vec4 texColor = texture(uTexMap, vUV);
             color = mix(uDiffuse, texColor.rgb, uUseTex) → 参与 Phong 三分量计算
```

要点：

- `loadTexture()` 里用 `UNPACK_FLIP_Y_WEBGL` 翻转 Y 轴，使图像坐标与 UV 方向一致；
- 每个物体的 `mat.tex` 是纹理表键名，`drawLit` 按物体切换绑定；`uUseTex` 决定是否参与混合（无纹理物体自动回落到纯色漫反射）；
- 立方体贴图单独走 `loadCubemap()`（6 个面分别 `texImage2D` 到 `TEXTURE_CUBE_MAP` 的 6 个目标，不做 Y 翻转），绑定在纹理单元 1。

### 2.2 木箱 UV 展开（十字展开示意）

木箱六个面共用同一张 `crate.jpg`（512×512，含边框木条 + 对角加固条 + 铆钉），每面 UV 覆盖整张图 [0,1]²：

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="560" height="420" font-family="monospace" font-size="13">
  <rect width="560" height="420" fill="#faf7f2"/>
  <g stroke="#8a6a45" stroke-width="2" fill="#ead9bd">
    <!-- 十字展开：上/左/中/右/下 五格示意（背面与底面同规格） -->
    <rect x="230" y="30"  width="100" height="100"/> <text x="243" y="85" stroke="none" fill="#5a4023">顶(+Y)</text>
    <rect x="130" y="130" width="100" height="100"/> <text x="143" y="185" stroke="none" fill="#5a4023">左(-X)</text>
    <rect x="230" y="130" width="100" height="100"/> <text x="243" y="185" stroke="none" fill="#5a4023">前(+Z)</text>
    <rect x="330" y="130" width="100" height="100"/> <text x="343" y="185" stroke="none" fill="#5a4023">右(+X)</text>
    <rect x="230" y="230" width="100" height="100"/> <text x="243" y="285" stroke="none" fill="#5a4023">底(-Y)</text>
  </g>
  <!-- UV 坐标轴 -->
  <g stroke="#c05050" stroke-width="2" fill="none">
    <path d="M 450 330 h 60"/> <path d="M 450 330 v -60"/>
  </g>
  <text x="515" y="335" fill="#c05050" stroke="none">U</text>
  <text x="442" y="265" fill="#c05050" stroke="none">V</text>
  <text x="130" y="360" fill="#666" stroke="none">每面 UV = (0,0)~(1,1)，共用同一张贴图；</text>
  <text x="130" y="380" fill="#666" stroke="none">createBoxData 按六面法线方向生成独立 UV 与面法线。</text>
  <text x="130" y="400" fill="#666" stroke="none">地板/墙面则用 createPlaneData 平铺 UV(>1) + REPEAT 拼接。</text>
</svg>
```

将上面 SVG 保存为 `uv_chart.svg` 或粘贴到任意支持 SVG 的查看器即可显示十字展开图。
（对应实现：`js/geometry.js → createBoxData()`，六面各自 push 4 顶点 UV 与法线。）

---

## 三、阴影贴图：FBO 两遍渲染原理

```
【第一遍 · 光源视角】                       【第二遍 · 相机视角】
  bindFramebuffer(shadowFBO)                 bindFramebuffer(null)
  viewport(1024×1024)                        正常视口
  clearColor(1,1,1,1) → 清深度               正常清屏
  CULL_FACE: 只画 casters（投射体）           绑定 shadowMap 为纹理单元 1
  progShadow：                               progPhong：
    gl_Position = uLightVP * uModel * pos       NdotL = dot(N, L)
    → 深度写入 DEPTH_COMPONENT24 纹理            投影到光源空间：clip = uLightVP * worldPos
                                                zMap = texture(uShadowMap, xy/N*0.5+0.5)
                                                bias = max(uBias*(1-NdotL)*4, uBias)
                                                shadow = zMap < zFrag - bias ? 0.3 : 1.0
                                                （PCF：3×3 采样取平均软化边缘）
```

- 深度 FBO：`DEPTH_COMPONENT24` 深度纹理 + `drawBuffers([gl.NONE])`（只写深度不写颜色）；
- 光源相机参数（FOV/Near/Far）与深度偏移 Bias 全部暴露在面板上，可现场演示 shadow acne 与 bias 的关系；
- PCF 3×3 软化锯齿边，可开关对比。
- 对比截图：`screenshots/shadow_on.png` / `shadow_off.png`。

---

## 四、颜色编码拾取

1. **编码**：拾取通道用第三套着色器（vertex-pick/fragment-pick），把物体 id+1 写进颜色：`outColor = vec4(float(id+1)/255.0, 0, 0, 1)`，渲染到与画布同尺寸的离屏 FBO（RGBA8 + 深度 renderbuffer）；
2. **点击**：鼠标点击画布时只跑拾取通道一次，`readPixels` 读取点击处 1 像素，R 通道 -1 还原物体 id（0 = 背景）；
3. **联动**：选中后
   - 该物体在正常通道以 `uHighlight=1.0` 绘制橙色描边发光；
   - 右侧面板「选中物体材质」区解锁，滑条实时改写该物体的环境系数 / 漫反射颜色 / 镜面强度 / 高光指数 / 反射率；
   - 点击空白处或「取消选中」恢复。
4. 需要把 CSS 像素换算成 backing store 像素（devicePixelRatio），并翻转 Y 轴后再 `readPixels`。

演示截图：`screenshots/picking_demo.png`（铬球被选中，HUD 与面板联动）。

---

## 五、扩展点 E3：Blinn–Phong

fragment-phong 中按 `uBlinn` 分支计算镜面项：

- Phong：`spec = pow(max(dot(R, V), 0), shininess)`（R = reflect(-L, N)）
- Blinn–Phong：`spec = pow(max(dot(H, N), 0), shininess)`（H = normalize(L + V)）

半程向量计算量更小，且在高光指数较大时高光形状更紧凑、更接近真实BRDF。对比截图见
`screenshots/blinn_phong.png`（Phong）与 `screenshots/blinn_blinn.png`（Blinn–Phong）。

---

## 六、截图

| 文件 | 内容 |
| --- | --- |
| scene_main.png | 默认机位 · 全部光照 + 阴影 + 纹理 + 环境贴图 |
| comp_ambient_only.png | 仅环境光 |
| comp_diffuse_only.png | 仅漫反射 |
| comp_specular_only.png | 仅镜面反射 |
| comp_all_on.png | 三分量全开 |
| shadow_on.png / shadow_off.png | 阴影贴图开 / 关对比 |
| envmap_close.png | 铬球环境贴图反射特写 |
| blinn_phong.png / blinn_blinn.png | E3：Phong vs Blinn–Phong |
| picking_demo.png | 颜色编码拾取：选中铬球 + 材质面板联动 |

---

## 七、代码结构

```
AP3-LightRoom/
├── index.html          # 页面 + 4 套 GLSL 着色器（phong / shadow / env / pick）+ 参数面板
├── css/style.css       # 面板样式
├── js/
│   ├── config.js       # 场景常量：房间尺寸、光源、阴影相机、材质预设
│   ├── geometry.js     # 几何生成：box / plane / wall / sphere / cylinder / lampshade / merge
│   ├── scene.js        # 物体清单（12 个）与光源工具函数
│   ├── shadows.js      # 阴影 FBO 初始化 + 第一遍渲染
│   ├── picking.js      # 拾取 FBO + readPixels 反解
│   ├── camera.js       # 轨道相机（拖拽/滚轮/点击判定）
│   ├── ui.js           # 参数面板绑定与选中联动
│   └── main.js         # 4 套程序 uniform 收集、纹理加载、渲染循环
├── Common/             # 教材工具库（initShaders.js / MV.js / webgl-utils.js）
├── textures/           # 程序生成的位图纹理（tools/gen_textures.py）
├── tools/gen_textures.py  # PIL 程序化纹理生成脚本
└── screenshots/        # 交付截图
```

## 八、已解决的渲染问题备忘

1. **圆柱/灯罩“皇冠”锯齿**：侧面四边形第二个三角形索引误用 `b+3`（下一段的底面顶点），应为 `b+2`（本段另一侧顶点），导致每个侧面出现一个跨两段的高瘦三角形。修正 `createCylinderData` / `createLampShadeData` 后消失。
2. 背面剔除开启前统一校准了地板/球体/圆柱端盖/灯罩的绕序（从外部看逆时针为正面）。
3. 相机默认机位放在房间内部，避免越过墙体外侧看到墙体背面。
