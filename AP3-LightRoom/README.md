# AP3 · 光照与纹理场景（光照与纹理房间）

> 课程：计算机图形学应用 · 作业 AP3
> 姓名：杨灿 · 学号：2406100425 · 班级：软件 242

## 在线演示（点击即可打开，无需本地运行）

**<https://xiaoxiayk.github.io/jsjtxap1/AP3-LightRoom/>**

仓库源码：<https://github.com/xiaoxiayk/jsjtxap1>

> 本地运行方式：先在项目根目录起一个本地服务器，比如运行 `python3 -m http.server 8765`，
> 然后在浏览器里输入 `http://localhost:8765/index.html`，Chrome、Edge、Firefox 都行，版本别太旧，要支持 WebGL 2.0。
> 这个项目不能直接双击 index.html 打开，因为浏览器会拦下纹理和着色器文件的加载，页面会是黑的，所以必须走 http 方式。

---

## 一、功能对照表

| 作业要求 | 实现 | 关键代码 |
| --- | --- | --- |
| 房间场景 ≥ 5 物体 + 方向光/点光 + 地面接影 | 场景做的是一个房间，里面一共摆了 12 个东西，木地板、三面墙、木桌、木箱、大理石基座、铬球、红球蓝球，另外还有一盏落地灯，灯座灯柱灯罩灯泡这些零件都是分开做的；灯给了两盏，一盏方向光一盏点光，点光在远处会变暗，地面能接住影子 | `js/scene.js`、`js/config.js` |
| 手写 Phong 着色器，4 个参数以 uniform 暴露并可实时调节 | Phong 着色器的代码是我照着公式一点点写的，4 个要调的参数做成了 uniform，环境光强度 `uAmbIntensity`、漫反射颜色 `uDiffuse`、镜面强度 `uSpecIntensity`、高光指数 `uShininess`，页面右边的滑条一动，画面马上就变 | `index.html`（fragment-phong）、`js/ui.js` |
| 三分量（环境/漫反射/镜面）独立开关 | 环境光、漫反射、镜面反射这三块各有一个开关，对应 `uAmbOn / uDiffOn / uSpecOn` 三个 uniform，在面板上打勾就行，勾上马上生效 | `index.html`、`js/ui.js` |
| 位图纹理 + UV 坐标 + 片元采样 | 贴图准备了 5 张，木地板、砖墙、木箱、大理石、灰泥，都是用程序画出来的图片，通过 `texImage2D` 交给 GPU，物体的顶点带着 UV 坐标，每个像素的颜色最后是靠 `texture(uTexMap, vUV)` 从图里查出来的 | `js/main.js`（loadTexture）、`index.html` |
| 立方体贴图环境贴图（高反射物体） | 铬球做了环境反射，做法是用 6 张 cubemap 图拼出一个假想的室内环境，球面上每个点按 `reflect(-V, N)` 算出反射方向去采样 `texture(uEnvMap, R)`，另外掺了一点 Fresnel，这样球的边缘反光会弱一点，看起来更像真球 | `index.html`（vertex-env / fragment-env）、`js/main.js`（loadCubemap） |
| 阴影贴图（FBO 两遍渲染，参数可调） | 影子是分两遍画的，第一遍把相机搬到光源位置，把场景深度写进一个 FBO，第二遍再切回正常相机，逐个像素比较深度，比出来的结果就是 0 或 1 的阴影因子；阴影相机的 FOV、Near、Far、Bias、PCF 这些都在面板上，随时能改 | `js/shadows.js`、`index.html`（vertex-shadow / fragment-shadow） |
| 颜色编码拾取 + 高亮 + 材质面板联动 | 拾取用的是第三套着色器，思路是把每个物体的 id+1 塞进颜色里画到一张看不见的 FBO 上，鼠标点哪里就用 `readPixels` 读哪里的像素，把 id 反推出来；点中的物体会加一圈橙色发光描边，右边的面板也会跟着切到这个物体的材质参数 | `js/picking.js`、`index.html`（vertex-pick / fragment-pick）、`js/ui.js` |
| 扩展 E3：Blinn–Phong 切换 | 面板上有一个复选框，勾上就切换成 Blinn–Phong，它和 Phong 的区别是高光计算改用半程向量 H，两种效果的对比图放在 `screenshots/blinn_phong.png` 和 `blinn_blinn.png` 里 | `index.html`（fragment-phong 的 `uBlinn` 分支） |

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

这张图的流程说明一下：

- 图片刚加载进来的时候 Y 方向和 UV 是反着的，所以 `loadTexture()` 里开了 `UNPACK_FLIP_Y_WEBGL` 让它先翻转一下，不翻的话贴出来是倒的；
- 每个物体自己带一个 `mat.tex` 记录要贴哪张图，真正画的时候 `drawLit` 会一个一个物体换绑纹理；要不要混入贴图颜色由 `uUseTex` 控制，没有贴图的物体就直接用纯色，不会出错；
- 立方体贴图没有走 `loadTexture()`，它是单独调 `loadCubemap()` 加载的，6 个面分别 `texImage2D` 到 `TEXTURE_CUBE_MAP` 的 6 个目标上，这一步同样不做 Y 翻转，绑定的纹理单元是 1 号。

### 2.2 木箱 UV 展开（十字展开示意）

木箱六个面贴的是同一张 `crate.jpg`，尺寸 512×512，图里画了边框木条、对角加固条和几颗铆钉，每个面的 UV 都铺满整张图，范围是 [0,1]²，展开出来是一个十字：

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

上面这段 SVG 存成 `uv_chart.svg`，或者贴到任意能打开 SVG 的工具里，就能看到这张十字展开图。
对应的代码在 `js/geometry.js` 的 `createBoxData()` 里，六个面各自 push 4 个顶点的 UV 和法线；
地板和墙面不一样，它们用的是 `createPlaneData`，UV 写成大于 1 的数，配合 REPEAT 让一张图重复铺满。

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

这个两遍流程几个关键点：

- 存深度的 FBO 用的是 `DEPTH_COMPONENT24` 格式的深度纹理，搭配 `drawBuffers([gl.NONE])`，也就是说颜色通道是关掉的，只往里写深度；
- 光源相机可以调的量有 FOV、Near、Far，再加上控制深浅比较余量的 Bias，全都接到了面板上，把 Bias 调小马上能看到 shadow acne，也就是物体表面出现一条条黑纹的现象，调大又会出彼得平移，所以这个参数要慢慢试；
- 锯齿感的影边靠 PCF 3×3 采样取平均来糊化，面板上能开关，开关一对比就明白它干了什么。
- 前后对比图在 `screenshots/shadow_on.png` 和 `shadow_off.png`。

---

## 四、颜色编码拾取

1. **编码**：拾取通道是第三套着色器，文件里叫 vertex-pick 和 fragment-pick，它把每个物体的 id 加 1 塞进颜色的 R 通道，写成 `outColor = vec4(float(id+1)/255.0, 0, 0, 1)`，画到一张和画布一样大的离屏 FBO 上，这张 FBO 是 RGBA8 格式外加一个深度 renderbuffer，用户看不到这次绘制；
2. **点击**：鼠标在画布上点下去，程序只跑一遍拾取通道，然后 `readPixels` 把点击位置那 1 个像素读回来，R 通道的值减 1 就是物体 id，读出来是 0 的话说明点在了背景上；
3. **联动**：选中一个物体之后，正常画面里它会以 `uHighlight=1.0` 画出一圈橙色发光描边；
   右边面板的「选中物体材质」区域同时解锁，里面的滑条直接连着这个物体的环境系数、漫反射颜色、镜面强度、高光指数和反射率，一拖就变；
   点空白处或者点「取消选中」就能退回原来的状态。
4. 还有一个容易踩的坑：CSS 像素和画布像素不是一回事，要先按 devicePixelRatio 换算一遍，Y 轴再翻一下，之后才能去 `readPixels`，顺序不对读出来的就是别的位置。

演示截图：`screenshots/picking_demo.png`（铬球被选中，HUD 与面板联动）。

---

## 五、扩展点 E3：Blinn–Phong

fragment-phong 里留了一个 `uBlinn` 分支，镜面那部分照它来算：

- Phong：`spec = pow(max(dot(R, V), 0), shininess)`（R = reflect(-L, N)）
- Blinn–Phong：`spec = pow(max(dot(H, N), 0), shininess)`（H = normalize(L + V)）

把两个公式放在一起比，半程向量算起来省事一点，而且高光指数调大之后，Blinn–Phong 的高光形状会收得比较紧，跟真实材质的表现更接近，所以很多引擎默认用的都是它。两种效果的对比截图在
`screenshots/blinn_phong.png`（Phong）和 `screenshots/blinn_blinn.png`（Blinn–Phong）里，切一下面板上的复选框就能看到差别。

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

1. **圆柱/灯罩“皇冠”锯齿**：这个 bug 花了我最多时间，场景做完之后大理石基座和落地灯的上半圈一直长着一圈锯齿状的尖刺，看上去像皇冠一样，换视角也去不掉。我一开始以为是光照和阴影的问题，把阴影关了、把贴图换了都没用，后来写了个对页面把几何换成盒子，锯齿一下子没了，才确定是圆柱几何本身的问题。对着索引检查之后发现，侧面四边形第二个三角形的索引写错了，写成了 `b+3`，那个位置是下一段的底面顶点，应该用 `b+2`，也就是本段另一侧的顶点，这一错，每个侧面都会多出一个跨两段的高瘦三角形，48 段叠起来就是那圈“皇冠”。把 `createCylinderData` 和 `createLampShadeData` 改过来之后，锯齿就再没出现过。
2. 开背面剔除之前还需要把每个面的绕序检查一遍，地板、球体、圆柱端盖、灯罩都改过，原则是从外面看是逆时针才算正面，有一条边序写反的话那块面就会被当成背面剔掉，画面上直接缺一块。
3. 相机的默认位置一开始放在房间外面，镜头能看到墙的背面，画面上有一块发暗的地方，后来我把默认机位挪到了房间里面，这个问题就没有了。
