"""Embed the two approved product fonts in an offline 109 React mock."""

import os
from pathlib import Path
import sys


def main():
    root = Path(__file__).resolve().parents[4]
    sys.path.insert(0, str(root / "scripts"))
    import build_design_mock as builder

    wheel = os.environ.get("EES_MOCK_WHEEL")
    folder = os.environ.get("EES_MOCK_FONTS")
    if not (wheel or folder):
        raise SystemExit("Set EES_MOCK_WHEEL or EES_MOCK_FONTS for scripts/build_design_mock.py")
    fonts = builder.load_fonts(folder, wheel)
    source = sys.stdin.buffer.read().decode("utf-8")
    text = "".join(sorted(set(source + builder.EXTRA_CHARS + "".join(map(chr, range(32, 127))))))
    faces = []
    for name, family in builder.FONT_FAMILIES.items():
        data, _ = builder.subset_font(fonts[name], text)
        faces.append(builder.font_face(family, data, "100 900"))
    license_text = (builder.UI_DIR / "font-licenses.txt").read_text(encoding="utf-8")
    html = source.replace("Inter Variable", "EES Inter").replace("Noto Sans KR Variable", "EES Noto Sans KR")
    html = html.replace("<style>", "<style>" + "".join(faces), 1)
    notice = '<script type="text/plain" id="font-licenses">' + license_text.replace("</", "<\\/") + "</script>"
    sys.stdout.buffer.write(html.replace("</body>", notice + "</body>").encode("utf-8"))


if __name__ == "__main__":
    main()
