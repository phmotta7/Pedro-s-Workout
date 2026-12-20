"""Gera os ícones do PWA (Pedro Treino) em public/icons e o favicon.

Uso: python scripts/make_icons.py
Requer Pillow. Paleta: #111111 (fundo), #FF9000 (destaque).
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

BG = (17, 17, 17, 255)
ACCENT = (255, 144, 0, 255)
ACCENT_SOFT = (255, 170, 60, 255)


def rounded_rect(draw: ImageDraw.ImageDraw, box, radius, fill):
    draw.rounded_rectangle(box, radius=radius, fill=fill)


def draw_icon(size: int, *, maskable: bool = False, rounded: bool = True) -> Image.Image:
    """Desenha o ícone com supersampling (4x) para bordas suaves."""
    ss = 4
    s = size * ss
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0) if not maskable else BG)
    draw = ImageDraw.Draw(img)

    # Fundo
    if maskable:
        draw.rectangle([0, 0, s, s], fill=BG)
    else:
        radius = int(s * 0.225)
        draw.rounded_rectangle([0, 0, s - 1, s - 1], radius=radius, fill=BG)

    # Brilho laranja suave no centro
    glow = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    pad = int(s * 0.10)
    gd.ellipse([pad, pad, s - pad, s - pad], fill=(255, 144, 0, 46))
    glow = glow.filter(ImageFilter.GaussianBlur(int(s * 0.11)))
    img.alpha_composite(glow)
    draw = ImageDraw.Draw(img)

    # Halter: largura total do glifo
    glyph_w = s * (0.46 if maskable else 0.58)
    cx, cy = s / 2, s / 2
    left = cx - glyph_w / 2
    right = cx + glyph_w / 2

    bar_h = glyph_w * 0.135
    plate_w = glyph_w * 0.175
    big_h = glyph_w * 0.78
    small_h = glyph_w * 0.52
    gap = glyph_w * 0.075
    r_bar = bar_h / 2
    r_plate = plate_w / 2

    # Barra central
    rounded_rect(draw, [left + plate_w, cy - r_bar, right - plate_w, cy + r_bar], r_bar, ACCENT)

    # Placas internas (maiores)
    for side in (-1, 1):
        inner_center = cx + side * (glyph_w / 2 - plate_w / 2)
        rounded_rect(
            draw,
            [inner_center - plate_w / 2, cy - big_h / 2, inner_center + plate_w / 2, cy + big_h / 2],
            r_plate,
            ACCENT,
        )

    # Placas externas (menores) e ponteiras
    outer_w = plate_w * 0.72
    outer_h = small_h * 0.9
    for side in (-1, 1):
        inner_center = cx + side * (glyph_w / 2 - plate_w / 2)
        outer_center = inner_center + side * (plate_w / 2 + outer_w / 2 + gap)
        rounded_rect(
            draw,
            [outer_center - outer_w / 2, cy - outer_h / 2, outer_center + outer_w / 2, cy + outer_h / 2],
            outer_w / 2,
            ACCENT_SOFT,
        )

    return img.resize((size, size), Image.LANCZOS)


def main():
    icon_192 = draw_icon(192)
    icon_192.save(OUT / "icon-192.png", optimize=True)

    icon_512 = draw_icon(512)
    icon_512.save(OUT / "icon-512.png", optimize=True)

    maskable_512 = draw_icon(512, maskable=True)
    maskable_512.save(OUT / "maskable-512.png", optimize=True)

    maskable_192 = draw_icon(192, maskable=True)
    maskable_192.save(OUT / "maskable-192.png", optimize=True)

    # Apple touch icon: sem transparência, fundo cheio
    apple = draw_icon(180, maskable=True)
    apple.save(OUT / "apple-touch-icon.png", optimize=True)

    # Favicon multi-tamanho
    favicon_sizes = [16, 32, 48]
    base = draw_icon(256)
    base.save(ROOT / "public" / "favicon.ico", format="ICO", sizes=[(sz, sz) for sz in favicon_sizes])

    print("Ícones gerados em", OUT)


if __name__ == "__main__":
    main()
