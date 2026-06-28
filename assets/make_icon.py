# 生成水滴图标 PNG，仅用标准库（zlib + struct），无第三方依赖。
# 输出 assets/icon.png（accent 蓝色水滴，透明背景，4x 超采样抗锯齿）。
import zlib, struct, math

SIZE = 256
SS = 4  # supersample
W = H = SIZE * SS

# accent 渐变两端
TOP = (125, 211, 252)   # #7DD3FC
BOT = (14, 165, 233)    # #0EA5E9
HI  = (255, 255, 255)   # 高光

def inside_drop(x, y):
    # 归一化到 [0,1]
    nx = x / W
    ny = y / H
    # 水滴：上尖下圆。圆心在下方，顶点在上方。
    cx = 0.5
    cy = 0.62
    r = 0.30
    # 圆部分
    dx = nx - cx
    dy = ny - cy
    in_circle = (dx * dx + dy * dy) <= r * r
    # 三角尖：顶点(0.5, 0.10) 连到圆最宽处(cx±r, cy)
    tip = (0.5, 0.10)
    left = (cx - r, cy)
    right = (cx + r, cy)
    in_tri = point_in_tri((nx, ny), tip, left, right)
    return in_circle or in_tri

def sign(o, a, b):
    return (o[0]-b[0])*(a[1]-b[1]) - (a[0]-b[0])*(o[1]-b[1])

def point_in_tri(p, a, b, c):
    d1 = sign(p, a, b)
    d2 = sign(p, b, c)
    d3 = sign(p, c, a)
    has_neg = (d1 < 0) or (d2 < 0) or (d3 < 0)
    has_pos = (d1 > 0) or (d2 > 0) or (d3 > 0)
    return not (has_neg and has_pos)

# 先在超采样网格算覆盖与颜色，再降采样
def color_at(x, y):
    ny = y / H
    t = max(0.0, min(1.0, (ny - 0.10) / 0.82))
    r = int(TOP[0] + (BOT[0]-TOP[0]) * t)
    g = int(TOP[1] + (BOT[1]-TOP[1]) * t)
    b = int(TOP[2] + (BOT[2]-TOP[2]) * t)
    # 高光：左上一小块
    hx, hy = 0.40, 0.40
    hd = math.hypot(x/W - hx, y/H - hy)
    if hd < 0.10:
        k = (0.10 - hd) / 0.10 * 0.55
        r = int(r + (HI[0]-r)*k)
        g = int(g + (HI[1]-g)*k)
        b = int(b + (HI[2]-b)*k)
    return (r, g, b)

# 计算每个超采样像素
mask = bytearray(W*H)
colr = bytearray(W*H*3)
for y in range(H):
    for x in range(W):
        if inside_drop(x, y):
            mask[y*W+x] = 1
            c = color_at(x, y)
            i = (y*W+x)*3
            colr[i]=c[0]; colr[i+1]=c[1]; colr[i+2]=c[2]

# 降采样到 SIZE
out = bytearray(SIZE*SIZE*4)
for oy in range(SIZE):
    for ox in range(SIZE):
        rs=gs=bs=cnt=0
        for sy in range(SS):
            for sx in range(SS):
                px = ox*SS+sx
                py = oy*SS+sy
                if mask[py*W+px]:
                    i=(py*W+px)*3
                    rs+=colr[i]; gs+=colr[i+1]; bs+=colr[i+2]; cnt+=1
        a = int(255 * cnt / (SS*SS))
        oi=(oy*SIZE+ox)*4
        if cnt:
            out[oi]=rs//cnt; out[oi+1]=gs//cnt; out[oi+2]=bs//cnt; out[oi+3]=a
        else:
            out[oi]=0; out[oi+1]=0; out[oi+2]=0; out[oi+3]=0

# 写 PNG
def png_chunk(typ, data):
    c = typ + data
    return struct.pack(">I", len(data)) + c + struct.pack(">I", zlib.crc32(c) & 0xffffffff)

raw = bytearray()
for y in range(SIZE):
    raw.append(0)  # filter type 0
    raw += out[y*SIZE*4:(y+1)*SIZE*4]

png = b"\x89PNG\r\n\x1a\n"
png += png_chunk(b"IHDR", struct.pack(">IIBBBBB", SIZE, SIZE, 8, 6, 0, 0, 0))
png += png_chunk(b"IDAT", zlib.compress(bytes(raw), 9))
png += png_chunk(b"IEND", b"")

with open("icon.png", "wb") as f:
    f.write(png)
print("icon.png written", SIZE, "x", SIZE)
