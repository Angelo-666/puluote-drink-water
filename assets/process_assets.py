# 把 stage2/ 下的白底 gif 抠成透明，转成透明动画 WebP，输出到 assets/pet/ 扁平目录。
# 原理：对每帧用"从四边边界 flood-fill 只删与边界相连的近白"抠背景，
# 白色宠物本体被深色描边挡住、不与边界相连，得以保留；再吃掉 1px 浅色白边消除光晕。
import os
import numpy as np
from scipy import ndimage
from PIL import Image, ImageSequence

SRC = os.path.join(os.path.dirname(__file__), "pet", "stage2")
OUT = os.path.join(os.path.dirname(__file__), "pet")
NAMES = ["idle", "idle2", "idle3", "drink", "call"]
WHITE_THR = 232      # 近白判定
HALO_LUM = 210       # 边缘浅色光晕判定
CANVAS = 256         # 输出画布

def cut_frame(rgba):
    arr = rgba.astype(np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    white = (r > WHITE_THR) & (g > WHITE_THR) & (b > WHITE_THR)
    lbl, _ = ndimage.label(white)
    border = set(lbl[0, :]) | set(lbl[-1, :]) | set(lbl[:, 0]) | set(lbl[:, -1])
    border.discard(0)
    bgmask = np.isin(lbl, list(border))
    # 吃掉紧贴背景的 1px 浅色光晕
    ring = ndimage.binary_dilation(bgmask, iterations=1) & (~bgmask)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    kill = bgmask | (ring & (lum > HALO_LUM))
    out = rgba.copy()
    out[kill, 3] = 0
    return out

def process(name):
    path = os.path.join(SRC, name + ".gif")
    if not os.path.exists(path):
        print("skip (missing):", name)
        return
    im = Image.open(path)
    frames, durations = [], []
    for fr in ImageSequence.Iterator(im):
        rgba = np.array(fr.convert("RGBA"))
        cut = cut_frame(rgba)
        img = Image.fromarray(cut, "RGBA")
        if img.size != (CANVAS, CANVAS):
            img = img.resize((CANVAS, CANVAS), Image.LANCZOS)
        frames.append(img)
        durations.append(fr.info.get("duration", 80))
    out_path = os.path.join(OUT, name + ".webp")
    frames[0].save(out_path, save_all=True, append_images=frames[1:],
                   duration=durations, loop=0, format="WEBP", lossless=True, method=4)
    size_kb = os.path.getsize(out_path) / 1024
    print(f"{name}: {len(frames)} frames -> {out_path} ({size_kb:.0f} KB)")
    return frames[0]

if __name__ == "__main__":
    first = None
    for n in NAMES:
        f = process(n)
        if n == "idle":
            first = f
    # 暗灰底预览首帧，验证桌面观感
    if first is not None:
        bg = Image.new("RGBA", first.size, (40, 46, 54, 255))
        bg.alpha_composite(first)
        dbg = os.path.join(os.path.dirname(__file__), "..", ".debug")
        os.makedirs(dbg, exist_ok=True)
        bg.convert("RGB").save(os.path.join(dbg, "webp_preview.png"))
        print("preview ->", os.path.join(dbg, "webp_preview.png"))
