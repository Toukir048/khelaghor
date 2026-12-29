# Cuts the sides, fronts and backs of the bus, the truck and the rickshaw out of the owner's reference sheets, straightens them,
# takes company names and badges off and writes made-up ones. Usage: heavy.py bus.png rickshaw.png truck.png outfolder font.ttf
import cv2, numpy as np, sys, os
from PIL import Image, ImageDraw, ImageFont
B, R, K = [cv2.imread(p) for p in sys.argv[1:4]]; OUT = sys.argv[4]; F = sys.argv[5]; os.makedirs(OUT, exist_ok=True)
def flat(im, q, w, h, o=(0, 0)):   # q: four corners in the 2x crop, clockwise from the top left
    s = np.float32([[x / 2 + o[0], y / 2 + o[1]] for x, y in q]); M = cv2.getPerspectiveTransform(s, np.float32([[0, 0], [w, 0], [w, h], [0, h]])); r = cv2.warpPerspective(im, M, (w, h), flags=cv2.INTER_LANCZOS4); b = cv2.GaussianBlur(r, (0, 0), 1.6); return cv2.addWeighted(r, 1.5, b, -.5, 0)
def save(n, im, q=88): cv2.imwrite(f'{OUT}/{n}.webp', im, [cv2.IMWRITE_WEBP_QUALITY, q])
def text(im, t, x, y, size, col, bold=800, anchor='mm', stroke=0, sc=(0, 0, 0)):
    p = Image.fromarray(cv2.cvtColor(im, cv2.COLOR_BGR2RGB)); f = ImageFont.truetype(F, size)
    try: f.set_variation_by_axes([bold])
    except Exception: pass
    ImageDraw.Draw(p).text((x, y), t, font=f, fill=col, anchor=anchor, stroke_width=stroke, stroke_fill=sc); return cv2.cvtColor(np.array(p), cv2.COLOR_RGB2BGR)
def fill(im, box, src=None):      # cover a box with the clean surface beside it
    x0, y0, x1, y1 = box; m = np.zeros(im.shape[:2], np.uint8); m[y0:y1, x0:x1] = 255; return cv2.inpaint(im, m, 9, cv2.INPAINT_TELEA)

def oval(im, cx, cy, rx, ry, col): cv2.ellipse(im, (cx, cy), (rx, ry), 0, 0, 360, col, -1, cv2.LINE_AA)
def halves(right, left, w, patch=None):    # a front seen at an angle: the near half is sharp, its mirror picture makes the other
    h = right.shape[0]; a = cv2.resize(right, (w // 2, h), interpolation=cv2.INTER_LANCZOS4)
    if patch: x0, y0, x1, y1 = patch; b = cv2.flip(cv2.resize(left, (w // 2, h), interpolation=cv2.INTER_LANCZOS4), 1); m = np.zeros((h, w // 2, 1), np.float32); m[y0:y1, x0:x1] = 1; m = cv2.GaussianBlur(m, (0, 0), 5)[..., None]; a = (a * (1 - m) + b * m).astype(np.uint8)
    return np.hstack([cv2.flip(a, 1), a])
def plate(im, x, y, w, h):
    cv2.rectangle(im, (x - w // 2, y - h // 2), (x + w // 2, y + h // 2), (70, 120, 20), -1); cv2.rectangle(im, (x - w // 2 + 2, y - h // 2 + 2), (x + w // 2 - 2, y + h // 2 - 2), (225, 235, 225), 1); im = text(im, 'ঢাকা মেট্রো', x, y - h // 5, int(h * .36), (240, 245, 240), 700); return text(im, '১১-৪৭২৬', x, y + h // 5, int(h * .42), (240, 245, 240), 800)
o = (60, 0)
side = flat(B, [(580, 92), (1547, 278), (1571, 692), (540, 808)], 2048, 560, o); side = fill(side, (690, 224, 1275, 332)); oval(side, 405, 556, 124, 168, (13, 12, 12)); oval(side, 1500, 552, 100, 150, (13, 12, 12)); save('bus_side', side)
f = flat(B, [(112, 88), (540, 66), (540, 808), (14, 792)], 640, 760, o); fr = halves(f[:, 208:612], f[:, 0:208], 640, (170, 60, 320, 308)); cv2.rectangle(fr, (26, 58), (614, 176), (17, 15, 14), -1); fr[170:184, 26:614] = cv2.GaussianBlur(fr[164:190, 26:614], (0, 0), 3)[6:20]; cv2.rectangle(fr, (190, 536), (450, 592), (16, 15, 15), -1); cv2.rectangle(fr, (236, 584), (404, 604), (15, 14, 14), -1); fr = fill(fr, (292, 610, 348, 648)); fr = plate(fr, 320, 736, 92, 40); save('bus_front', fr)
b = flat(B, [(1528, 1566), (1772, 1570), (1776, 1896), (1514, 1890)], 512, 640); b = fill(b, (80, 196, 480, 292)); b = plate(b, 250, 588, 92, 40); save('bus_back', b)
o = (20, 0)
c = flat(K, [(540, 105), (735, 122), (750, 640), (536, 640)], 400, 640, o); c = fill(c, (26, 296, 100, 384)); pts = np.array([[34, 50], [250, 62], [302, 252], [22, 310]], np.int32); g = np.zeros_like(c); 
for y in range(640): g[y] = np.array([44, 38, 33]) * (1 - y / 900) + 6
m = np.zeros(c.shape[:2], np.uint8); cv2.fillPoly(m, [np.array([[26, 58], [286, 62], [304, 248], [24, 306]], np.int32)], 255); m = cv2.GaussianBlur(m, (0, 0), 1.2)[..., None] / 255.; c = (c * (1 - m) + g * m).astype(np.uint8); c = fill(c, (0, 8, 34, 330)); c = fill(c, (34, 6, 160, 50)); oval(c, 316, 640, 150, 128, (12, 12, 12)); save('truck_cab', c)
x = flat(K, [(735, 262), (1475, 352), (1476, 545), (735, 532)], 1400, 330, o)[:, 112:1392]; save('truck_box', cv2.resize(x, (1280, 320)))
t = flat(K, [(690, 22), (1465, 190), (1475, 362), (735, 268)], 1400, 400, o)[92:396, 140:1388]; save('truck_tarp', cv2.resize(t, (1024, 256)))
f = flat(K, [(118, 122), (533, 108), (545, 752), (18, 742)], 640, 800, o); fr = halves(f[:, 226:636], f[:, 0:226], 640); cv2.fillPoly(fr, [np.array([[214, 506], [426, 506], [406, 624], [234, 624]], np.int32)], (40, 38, 38), cv2.LINE_AA); fr = fill(fr, (276, 470, 364, 506)); fr = text(fr, 'পদ্মা', 320, 556, 54, (214, 218, 222), 800, stroke=2, sc=(20, 20, 22)); fr = plate(fr, 320, 736, 110, 58); save('truck_front', fr)
save('truck_sign', flat(K, [(160, 82), (520, 28), (520, 92), (162, 140)], 512, 100, o)); bk = flat(K, [(1604, 1544), (1902, 1548), (1896, 1876), (1602, 1872)], 512, 600); bk = plate(bk, 258, 570, 116, 62); save('truck_back', bk)
save('truck_wheel', flat(K, [(575, 605), (800, 605), (800, 908), (575, 908)], 256, 256, o)); save('bus_wheel', flat(B, [(760, 620), (884, 620), (884, 852), (760, 852)], 256, 256, (60, 0)))
# rickshaw: cloth, seat, painted board
def cut(im, x0, y0, x1, y1, w, h): r = cv2.resize(im[y0:y1, x0:x1], (w, h), interpolation=cv2.INTER_LANCZOS4); return cv2.addWeighted(r, 1.4, cv2.GaussianBlur(r, (0, 0), 1.5), -.4, 0)
save('r_hood', flat(R, [(1000, 60), (1096, 92), (1112, 270), (1030, 262)], 256, 384, (20, 0))); save('r_seat', flat(R, [(757, 436), (978, 428), (968, 492), (758, 494)], 256, 96, (20, 0))); save('r_front', flat(R, [(764, 512), (956, 512), (946, 612), (766, 602)], 256, 128, (20, 0))); save('r_board', cut(R, 1031, 134, 1124, 188, 256, 144)); save('r_side', cut(R, 1132, 516, 1214, 668, 192, 320)); save('r_red', cut(R, 950, 648, 1040, 706, 256, 160))
