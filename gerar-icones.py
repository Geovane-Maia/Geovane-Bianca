"""Gera os ícones do PWA (coração dourado sobre fundo creme)."""
import math
from PIL import Image, ImageDraw

CREAM = (253, 251, 248, 255)
GOLD = (185, 154, 95, 255)
ROSE = (226, 211, 192, 255)


def heart_points(cx, cy, size, steps=720):
    pts = []
    for i in range(steps):
        t = 2 * math.pi * i / steps
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x * size / 32.0, cy - y * size / 32.0))
    return pts


def make(size, path, padding=0.18, ring=True):
    img = Image.new("RGBA", (size, size), CREAM)
    d = ImageDraw.Draw(img)
    if ring:
        m = size * 0.06
        d.ellipse([m, m, size - m, size - m], outline=ROSE, width=max(2, size // 90))
    heart = heart_points(size / 2, size * 0.52, size * (1 - 2 * padding))
    d.polygon(heart, fill=GOLD)
    img.save(path, "PNG")
    print(path, size)


make(192, "assets/img/icon-192.png", padding=0.22)
make(512, "assets/img/icon-512.png", padding=0.22)
make(512, "assets/img/icon-maskable-512.png", padding=0.30, ring=False)
make(180, "assets/img/apple-touch-icon.png", padding=0.20)
