# 生成 AP3 场景所需位图纹理（木地板 / 砖墙 / 木箱 / 大理石 / 灰泥 / cubemap 六面）
import math
import random
from PIL import Image, ImageDraw, ImageFilter

OUT = "textures"
random.seed(2026)


def save(img, name, q=92):
    img.save(f"{OUT}/{name}", quality=q)
    print("written", name, img.size)


# ---------------- 木地板（可平铺） ----------------
def wood_floor(w=512, h=512):
    img = Image.new("RGB", (w, h))
    px = img.load()
    plank_h = 74
    plank_w = 512                     # 长条木板：横向拼缝只在错位处出现
    for y in range(h):
        row = y // plank_h
        offset = (row * 213) % plank_w
        for x in range(w):
            gx = (x + offset) % plank_w
            is_gap_x = gx < 3
            is_gap_y = (y % plank_h) < 2
            grain = math.sin((x + offset * 3) * 0.02 + row * 5.1) * 0.5 \
                  + math.sin(x * 0.011 + y * 0.017 + row * 2.3) * 0.5
            t = 0.66 + 0.09 * grain + random.uniform(-0.03, 0.03)
            base = (176, 122, 72)
            r, g, b = [int(min(255, max(0, c * t))) for c in base]
            if is_gap_x or is_gap_y:
                r, g, b = r // 3, g // 3, b // 3
            px[x, y] = (r, g, b)
    return img


# ---------------- 砖墙（可平铺） ----------------
def brick_wall(w=512, h=512):
    img = Image.new("RGB", (w, h))
    px = img.load()
    bh, bw = 42, 128
    mortar = (188, 182, 172)
    for y in range(h):
        row = y // bh
        gy = y % bh
        offset = (row % 2) * (bw // 2)
        for x in range(w):
            gx = (x + offset) % bw
            in_row_gap = gy < 6
            in_col_gap = gx < 6
            if in_row_gap or in_col_gap:
                n = random.uniform(-6, 6)
                px[x, y] = tuple(int(c + n) for c in mortar)
            else:
                shade = 0.82 + ((x + offset) // bw * 37 % 13) / 55.0 + random.uniform(-0.05, 0.05)
                edge = min(gx, bw - gx) / 6.0
                if edge < 1.0:
                    shade *= 0.9 + 0.1 * edge
                base = (146, 62, 46)
                px[x, y] = tuple(int(min(255, max(0, c * shade))) for c in base)
    return img


# ---------------- 木箱面（UV 展开中的“一个面”，六面共用） ----------------
def crate(w=512, h=512):
    img = Image.new("RGB", (w, h))
    px = img.load()
    for y in range(h):
        for x in range(w):
            grain = math.sin(x * 0.055 + math.sin(y * 0.013) * 6.0)
            t = 0.72 + 0.14 * grain + random.uniform(-0.04, 0.04)
            px[x, y] = tuple(int(min(255, c * t)) for c in (196, 146, 88))
    d = ImageDraw.Draw(img)
    m = 26          # 边框木条宽
    d.rectangle([0, 0, w - 1, h - 1], outline=(96, 62, 30), width=4)
    for e in (m, w - m):
        d.line([(e, 0), (e, h)], fill=(112, 74, 36), width=14)
        d.line([(0, e), (w, e)], fill=(112, 74, 36), width=14)
    # 对角加固条
    d.line([(m, m), (w - m, h - m)], fill=(120, 82, 42), width=18)
    d.line([(w - m, m), (m, h - m)], fill=(120, 82, 42), width=18)
    # 铆钉
    for cx in (m // 2 + 6, w - m // 2 - 6):
        for cy in (m // 2 + 6, h - m // 2 - 6, h // 2):
            d.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], fill=(70, 70, 76))
    return img.filter(ImageFilter.SMOOTH_MORE)


# ---------------- 大理石（基座） ----------------
def marble(w=256, h=256):
    img = Image.new("RGB", (w, h), (224, 222, 216))
    px = img.load()
    for y in range(h):                       # 极轻微噪点，模拟石材表面
        for x in range(w):
            n = random.uniform(-4, 4)
            px[x, y] = tuple(int(c + n) for c in (224, 222, 216))
    return img.filter(ImageFilter.GaussianBlur(0.4))


# ---------------- 灰泥墙面（细微噪声） ----------------
def plaster(w=256, h=256):
    img = Image.new("RGB", (w, h), (214, 208, 196))
    px = img.load()
    for y in range(h):
        for x in range(w):
            n = random.uniform(-7, 7) + math.sin(x * 0.31) * math.sin(y * 0.27) * 3
            px[x, y] = tuple(int(c + n) for c in (214, 208, 196))
    return img.filter(ImageFilter.GaussianBlur(0.5))


# ---------------- cubemap 六面：室内环境（供反射球采样） ----------------
# 布局：+Y 暖白天花板，-Y 深色地板，侧面 = 墙 + 明亮“窗口”矩形（制造球面高光条）
def cube_face(w=256, h=256):
    return Image.new("RGB", (w, h))


def cube_py():
    img = cube_face()
    d = ImageDraw.Draw(img)
    for y in range(256):                     # 暖色天花板渐变
        t = y / 255.0
        d.line([(0, y), (255, y)], fill=(int(248 - 24 * t), int(242 - 30 * t), int(228 - 40 * t)))
    d.rectangle([60, 60, 195, 195], fill=(255, 252, 244))   # 中央顶灯
    return img


def cube_ny():
    img = cube_face()
    d = ImageDraw.Draw(img)
    for y in range(256):
        t = y / 255.0
        d.line([(0, y), (255, y)], fill=(int(96 - 40 * t), int(78 - 32 * t), int(60 - 26 * t)))
    for i in range(0, 256, 64):              # 地板拼缝
        d.line([(i, 0), (i, 255)], fill=(58, 46, 36), width=3)
        d.line([(0, i), (255, i)], fill=(58, 46, 36), width=3)
    return img


def cube_side(sun_side=False):
    img = cube_face()
    d = ImageDraw.Draw(img)
    horizon = 150
    for y in range(256):
        if y < horizon:                       # 上半：墙
            t = y / horizon
            c = (int(206 - 26 * t), int(200 - 28 * t), int(188 - 30 * t))
        else:                                 # 下半：地面
            t = (y - horizon) / (255 - horizon)
            c = (int(120 - 30 * t), int(96 - 26 * t), int(74 - 20 * t))
        d.line([(0, y), (255, y)], fill=c)
    # 两扇亮窗（模拟窗光入射，反射球上出现明亮条带）
    d.rectangle([28, 44, 100, 138], fill=(252, 246, 224))
    d.rectangle([160, 44, 232, 138], fill=(252, 246, 224))
    d.line([(64, 44), (64, 138)], fill=(150, 150, 148), width=4)
    d.line([(196, 44), (196, 138)], fill=(150, 150, 148), width=4)
    if sun_side:                              # 其中一面加一个“太阳”亮斑
        d.ellipse([105, 60, 145, 100], fill=(255, 255, 250))
    return img


save(wood_floor(), "wood_floor.jpg")
save(brick_wall(), "brick_wall.jpg")
save(crate(), "crate.jpg")
save(marble(), "marble.jpg")
save(plaster(), "plaster.jpg")
save(cube_py(), "cubemap_py.jpg")
save(cube_ny(), "cubemap_ny.jpg")
save(cube_side(False), "cubemap_px.jpg")
save(cube_side(False), "cubemap_nx.jpg")
save(cube_side(True), "cubemap_pz.jpg")
save(cube_side(False), "cubemap_nz.jpg")
print("all done")
