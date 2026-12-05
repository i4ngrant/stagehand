"""Draw the Stagehand app icon into build/ (icon.png and a multi-size icon.ico).

    py tools/make_icon.py        (needs Pillow: py -m pip install pillow)

A dark rounded tile with a window popping up and an amber cursor in front.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

S = 1024  # draw large, then scale down for smooth edges
OUT = Path(__file__).resolve().parent.parent / "build"


def draw():
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((40, 40, S - 40, S - 40), radius=210, fill=(24, 26, 34, 255))

    # window with a soft shadow
    shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle((200, 250, 820, 730), radius=46, fill=(0, 0, 0, 170))
    img.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(28)), (0, 24))
    d.rounded_rectangle((200, 230, 820, 710), radius=46, fill=(236, 233, 226, 255))
    d.rounded_rectangle((200, 230, 820, 320), radius=46, fill=(52, 58, 78, 255))
    d.rectangle((200, 280, 820, 320), fill=(52, 58, 78, 255))
    for i, c in enumerate([(240, 96, 80), (245, 165, 36), (90, 190, 110)]):
        x = 260 + i * 62
        d.ellipse((x - 18, 257, x + 18, 293), fill=c + (255,))
    d.rounded_rectangle((260, 370, 620, 410), radius=20, fill=(200, 196, 188, 255))
    d.rounded_rectangle((260, 440, 540, 480), radius=20, fill=(214, 210, 202, 255))

    # cursor arrow
    arrow = [(600, 520), (600, 900), (690, 815), (750, 940), (810, 912), (752, 790), (870, 790)]
    d.polygon([(x + 10, y + 14) for x, y in arrow], fill=(0, 0, 0, 120))
    d.polygon(arrow, fill=(245, 165, 36, 255), outline=(26, 18, 4, 255), width=14)
    return img


def main():
    OUT.mkdir(exist_ok=True)
    img = draw()
    img.resize((512, 512), Image.LANCZOS).save(OUT / "icon.png")
    img.resize((256, 256), Image.LANCZOS).save(
        OUT / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    print(f"Wrote {OUT / 'icon.png'} and {OUT / 'icon.ico'}")


if __name__ == "__main__":
    main()
