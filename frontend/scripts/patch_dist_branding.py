"""Apply app-level Granthika branding to the prebuilt frontend bundle.

The React source tree is not rebuilt for the desktop package (the shipped dist is
the pixel-identical UI). This script changes only application-level strings and
logos, leaving SOUL form labels, messages, and report names untouched.

It is idempotent: running it on an already-patched dist reports the skipped
replacements instead of failing.
"""

from pathlib import Path
import shutil
import sys

ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / "frontend" / "dist"
ASSETS = DIST / "assets"
JS = ASSETS / "index-DJ-1n-GB.js"
CSS = ASSETS / "index-CCaavW4u.css"
HTML = DIST / "index.html"
ICON = ROOT / "rust" / "granthika-app" / "icons" / "icon.ico"

REPLACEMENTS = [
    ('children:"SOUL 3.0"', 'children:"Granthika"'),
    ('alt:"SOUL 3.0"', 'alt:"Granthika"'),
    ('"auth-copyright",children:"SOUL 3.0 ', '"auth-copyright",children:"Granthika '),
    ('document.title="SOUL 3.0"', 'document.title="Granthika"'),
    ('"Exit SOUL 3.0"', '"Exit Granthika"'),
    ('title:"SOUL 3.0"', 'title:"Granthika"'),
    ('title:l="SOUL 3.0"', 'title:l="Granthika"'),
    ("Enter your SOUL credentials to continue.", "Enter your Granthika credentials to continue."),
]


def require(path: Path, description: str) -> None:
    if not path.exists():
        sys.exit(f"missing {description}: {path}")


def main() -> None:
    require(JS, "prebuilt JavaScript bundle")
    require(CSS, "prebuilt CSS bundle")
    require(HTML, "prebuilt index.html")
    require(ICON, "Granthika icon (run make_icons.py first)")

    js = JS.read_text(encoding="utf-8", errors="surrogateescape")
    changed = False
    for old, new in REPLACEMENTS:
        old_count = js.count(old)
        if old_count:
            js = js.replace(old, new)
            changed = True
            print(f"replaced {old_count:2d} x {old[:68]}")
        elif js.count(new):
            print(f"already applied: {new[:68]}")
        else:
            sys.exit(f"missing expected string: {old}")
    if changed:
        JS.write_text(js, encoding="utf-8", errors="surrogateescape")

    html = HTML.read_text(encoding="utf-8")
    if "<title>SOUL 3.0</title>" in html:
        html = html.replace("<title>SOUL 3.0</title>", "<title>Granthika</title>")
        HTML.write_text(html, encoding="utf-8")
        print("replaced document title")
    elif "<title>Granthika</title>" in html:
        print("document title already applied")
    else:
        sys.exit("unexpected index.html title")

    for name in ("dark.png", "Light.png"):
        shutil.copyfile(ROOT / "frontend" / "assets" / name, ASSETS / name)
    shutil.copyfile(ICON, ASSETS / "application.ico")
    # Fallback mark for hosts that do not apply CSS image replacement.
    shutil.copyfile(ROOT / "frontend" / "assets" / "Light.png", ASSETS / "application.png")

    css = CSS.read_text(encoding="utf-8")
    marker = "/* Granthika app identity logo */"
    if marker not in css:
        css += (
            "\n/* Granthika app identity logo */\n"
            'img[src="./assets/application.png"]{content:url("./Light.png")}\n'
            '[data-theme="dark"] img[src="./assets/application.png"]{content:url("./dark.png")}\n'
        )
        CSS.write_text(css, encoding="utf-8")
        print("appended theme-aware logo rules")
    else:
        print("theme-aware logo rules already present")

    print(f"remaining in-app 'SOUL 3.0' occurrences: {js.count('SOUL 3.0')}")
    print("branding patch complete")


if __name__ == "__main__":
    main()
