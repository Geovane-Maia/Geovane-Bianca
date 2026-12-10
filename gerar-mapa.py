"""Gera assets/js/world.js com o contorno dos continentes.

Fonte: Natural Earth 110m (domínio público).
Projeção: equirretangular. Saída: um único path SVG no viewBox 1000x500.
Uso:  python gerar-mapa.py caminho/ne_110m_land.geojson
"""
import json
import sys
from pathlib import Path

W, H = 1000, 500
EPS = 1.1          # tolerância da simplificação, em unidades do viewBox
MIN_AREA = 0.35    # descarta ilhas minúsculas
SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/land.geojson")
OUT = Path(__file__).resolve().parent / "assets/js/world.js"


def project(ring):
    return [((lon + 180.0) / 360.0 * W, (90.0 - lat) / 180.0 * H) for lon, lat in ring]


def ring_area(pts):
    s = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        s += x1 * y2 - x2 * y1
    return abs(s) / 2.0


def rdp(pts, eps):
    """Douglas-Peucker iterativo."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        first, last = stack.pop()
        x1, y1 = pts[first]
        x2, y2 = pts[last]
        dx, dy = x2 - x1, y2 - y1
        norm = (dx * dx + dy * dy) ** 0.5
        best_i, best_d = -1, -1.0
        for i in range(first + 1, last):
            px, py = pts[i]
            if norm == 0:
                d = ((px - x1) ** 2 + (py - y1) ** 2) ** 0.5
            else:
                d = abs(dy * px - dx * py + x2 * y1 - y2 * x1) / norm
            if d > best_d:
                best_i, best_d = i, d
        if best_d > eps and best_i > 0:
            keep[best_i] = True
            stack.append((first, best_i))
            stack.append((best_i, last))
    return [p for p, k in zip(pts, keep) if k]


def fmt(v):
    t = f"{v:.1f}"
    return t[:-2] if t.endswith(".0") else t


def main():
    data = json.loads(SRC.read_text(encoding="utf-8"))
    parts = []
    rings = 0

    for feature in data["features"]:
        geom = feature.get("geometry") or {}
        gtype = geom.get("type")
        coords = geom.get("coordinates") or []
        polygons = [coords] if gtype == "Polygon" else coords
        for polygon in polygons:
            for ring in polygon:
                if len(ring) < 4:
                    continue
                lats = [c[1] for c in ring]
                if max(lats) < -58:      # Antártida
                    continue
                pts = project([(c[0], c[1]) for c in ring])
                if ring_area(pts) < MIN_AREA:
                    continue
                simp = rdp(pts, EPS)
                if len(simp) < 3:
                    continue
                rings += 1
                d = "M" + " ".join(f"{fmt(x)} {fmt(y)}" for x, y in simp) + "Z"
                parts.append(d)

    path = "".join(parts)
    js = (
        "/* Gerado por gerar-mapa.py — contorno dos continentes (Natural Earth 110m,\n"
        "   domínio público). Projeção equirretangular no viewBox 0 0 1000 500.\n"
        "   Não edite à mão: rode o script para gerar de novo. */\n\n"
        f'export const WORLD_LAND = "{path}";\n'
    )
    OUT.write_text(js, encoding="utf-8")
    print(f"{rings} anéis, {len(path)} caracteres de path, arquivo com {len(js)} bytes")
    print(f"escrito em {OUT}")


if __name__ == "__main__":
    main()
