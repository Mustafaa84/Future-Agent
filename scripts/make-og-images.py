#!/usr/bin/env python3
"""Generate the social preview card for every published tool page.

Each tool page points its og:image (and its JSON-LD image) at
/public/images/tools/<slug>.jpg. This script draws that file: the tool name,
its category and the site domain on the site's own dark background, with the
tool's logo beside it.

Run from the repo root:

    python3 scripts/make-og-images.py tools.json

where tools.json is the published tool list, e.g. straight from the database:

    curl -s -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
      "$SUPABASE_URL/rest/v1/ai_tools?select=slug,name,category&published=eq.true" \
      > tools.json

scripts/check-data.mjs fails the build if a published tool has no card here,
so a new tool cannot ship with a broken preview.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1200, 630
BG = (11, 18, 32)
BG_GLOW = (13, 33, 48)
CYAN = (34, 211, 238)
WHITE = (255, 255, 255)
MUTED = (148, 163, 184)
DIM = (100, 116, 139)

FONT_DIR = Path("/usr/share/fonts/truetype/quicksand")
BOLD = FONT_DIR / "Quicksand-Bold.ttf"
MEDIUM = FONT_DIR / "Quicksand-Medium.ttf"

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "images" / "tools"
LOGOS = ROOT / "public" / "logos"


def font(path, size):
    try:
        return ImageFont.truetype(str(path), size)
    except OSError:
        return ImageFont.load_default(size)


def fit_lines(draw, text, path, max_width, start_size, min_size=40):
    """Shrink the font until the text wraps to at most two lines inside max_width."""
    size = start_size
    while size >= min_size:
        f = font(path, size)
        words = text.split()
        lines, cur = [], ""
        for word in words:
            trial = f"{cur} {word}".strip()
            if draw.textlength(trial, font=f) <= max_width or not cur:
                cur = trial
            else:
                lines.append(cur)
                cur = word
        if cur:
            lines.append(cur)
        if len(lines) <= 2 and all(draw.textlength(l, font=f) <= max_width for l in lines):
            return f, lines
        size -= 4
    f = font(path, min_size)
    return f, [text]


def rounded_glow(img):
    """A soft cyan wash in the top right, so the card is not a flat rectangle."""
    glow = Image.new("RGB", (W, H), BG_GLOW)
    mask = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(mask)
    d.ellipse([W - 620, -260, W + 220, 420], fill=110)
    mask = mask.filter(ImageFilter.GaussianBlur(120))
    img.paste(glow, (0, 0), mask)


def draw_logo(card, slug):
    for name in (f"{slug}.png", f"{slug}-wordmark.png"):
        p = LOGOS / name
        if not p.exists():
            continue
        logo = Image.open(p).convert("RGBA")
        # Trim the transparent border so every mark fills the panel the same way.
        box = logo.getbbox()
        if box:
            logo = logo.crop(box)
        wide = logo.width / logo.height > 2
        if wide:
            target_w = 340
            logo = logo.resize((target_w, int(logo.height * target_w / logo.width)), Image.LANCZOS)
            x = W - 90 - logo.width
            y = (H - logo.height) // 2
            card.paste(logo, (x, y), logo)
        else:
            box, pad = 300, 52
            panel = Image.new("RGBA", (box, box), (255, 255, 255, 255))
            inner = logo.copy()
            inner.thumbnail((box - pad * 2, box - pad * 2), Image.LANCZOS)
            panel.paste(inner, ((box - inner.width) // 2, (box - inner.height) // 2), inner)
            mask = Image.new("L", (box, box), 0)
            ImageDraw.Draw(mask).rounded_rectangle([0, 0, box - 1, box - 1], radius=44, fill=255)
            card.paste(panel, (W - 90 - box, (H - box) // 2), mask)
        return True
    return False


def build(tool):
    slug, name = tool["slug"], tool["name"]
    category = (tool.get("category") or "").upper()

    card = Image.new("RGB", (W, H), BG)
    rounded_glow(card)
    draw = ImageDraw.Draw(card)

    left, text_width = 80, 700
    draw.text((left, 96), category, font=font(BOLD, 28), fill=CYAN)

    name_font, lines = fit_lines(draw, name, BOLD, text_width, 88)
    y = 150
    for line in lines:
        draw.text((left, y), line, font=name_font, fill=WHITE)
        y += int(name_font.size * 1.12) + 6

    y += 28
    draw.line([(left, y), (left + 88, y)], fill=CYAN, width=5)
    y += 26
    draw.text((left, y), "Review, pricing and how it compares", font=font(MEDIUM, 34), fill=MUTED)

    draw.text((left, H - 96), "futureagent.net", font=font(MEDIUM, 30), fill=DIM)

    if not draw_logo(card, slug):
        print(f"  no logo for {slug}, text only")

    OUT.mkdir(parents=True, exist_ok=True)
    dest = OUT / f"{slug}.jpg"
    card.save(dest, "JPEG", quality=88, optimize=True, progressive=True)
    return dest


def main():
    if len(sys.argv) < 2:
        sys.exit("usage: make-og-images.py tools.json")
    tools = json.loads(Path(sys.argv[1]).read_text())
    for tool in tools:
        dest = build(tool)
        print(f"{tool['slug']:20s} {dest.stat().st_size / 1024:6.1f} KB  {dest}")


if __name__ == "__main__":
    main()
