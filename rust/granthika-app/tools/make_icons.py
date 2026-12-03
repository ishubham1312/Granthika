"""Create the Granthika Windows icon set from frontend/assets/Light.png."""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "frontend" / "assets" / "Light.png"
OUT = ROOT / "rust" / "granthika-app" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

image = Image.open(SRC).convert("RGBA")
alpha = image.getchannel("A")
bbox = alpha.getbbox()
if bbox:
    image = image.crop(bbox)

side = max(image.width, image.height)
pad = int(side * 0.06)
canvas_side = side + pad * 2
canvas = Image.new("RGBA", (canvas_side, canvas_side), (0, 0, 0, 0))
canvas.paste(
    image,
    ((canvas_side - image.width) // 2, (canvas_side - image.height) // 2),
    image,
)

master = canvas.resize((512, 512), Image.LANCZOS)
master.save(OUT / "icon.png")
master.save(
    OUT / "icon.ico",
    sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
)
for name, dimension in (("32x32.png", 32), ("128x128.png", 128), ("128x128@2x.png", 256)):
    master.resize((dimension, dimension), Image.LANCZOS).save(OUT / name)

print("icons written to", OUT)
