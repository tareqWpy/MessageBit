import os

from PIL import Image, ImageDraw


ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets")
SIZES = [16, 24, 32, 48, 64, 128, 256]


def default_image(size=256):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pad = int(size * 0.12)
    r = int(size * 0.22)
    d.rounded_rectangle([pad, pad, size - pad, size - pad], radius=r, fill=(76, 141, 255, 255))
    bw = int(size * 0.16)
    d.rounded_rectangle(
        [int(size * 0.30), int(size * 0.34), int(size * 0.70), int(size * 0.60)],
        radius=int(size * 0.07),
        fill=(255, 255, 255, 255),
    )
    d.polygon(
        [(int(size * 0.40), int(size * 0.60)), (int(size * 0.40), int(size * 0.72)), (int(size * 0.52), int(size * 0.60))],
        fill=(255, 255, 255, 255),
    )
    return img


def load_source():
    src = os.path.join(ASSETS, "source.png")
    if os.path.exists(src):
        return Image.open(src).convert("RGBA")
    return default_image(256)


def fit_canvas(img, target=256, fill=0.94):
    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)
    side = int(target * fill)
    w, h = img.size
    scale = side / max(w, h)
    img = img.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.LANCZOS)
    canvas = Image.new("RGBA", (target, target), (0, 0, 0, 0))
    canvas.paste(img, ((target - img.size[0]) // 2, (target - img.size[1]) // 2), img)
    return canvas


def main():
    os.makedirs(ASSETS, exist_ok=True)
    base = fit_canvas(load_source(), 256, 0.94)
    base.save(os.path.join(ASSETS, "icon.png"))
    base.save(
        os.path.join(ASSETS, "icon.ico"),
        sizes=[(s, s) for s in SIZES],
    )
    print("wrote", os.path.join(ASSETS, "icon.png"))
    print("wrote", os.path.join(ASSETS, "icon.ico"))


if __name__ == "__main__":
    main()
