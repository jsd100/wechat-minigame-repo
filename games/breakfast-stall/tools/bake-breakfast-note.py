"""Bake the breakfast handoff note with a local, OFL-licensed handwriting font."""
import argparse
import subprocess
import tempfile
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
FONT_DIR = PROJECT / "tools/assets/long-cang"
TEXT = "出餐啦"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--font", type=Path, default=PROJECT / "tools/assets/long-cang/long-cang.ttf")
    parser.add_argument("--output", type=Path, default=PROJECT / "assets/resources/breakfast-art/breakfast-note.png")
    args = parser.parse_args()
    if not args.font.is_file():
        parser.error(f"Local handwriting font not found: {args.font}")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="breakfast-note-") as temp:
        paper = Path(temp) / "paper.png"
        writing = Path(temp) / "writing.png"
        torn = ",".join(f"{x},{254 if x % 24 else 249}" for x in range(12, 301, 12))
        subprocess.run([
            "magick", "-size", "312x266", "xc:none",
            "-fill", "#faedce", "-stroke", "#d4b786", "-strokewidth", "1",
            "-draw", f"polygon 12,8 300,8 300,249 {torn} 12,249",
            "-fill", "#28624f", "-stroke", "none", "-draw", "rectangle 12,8 300,38",
            "PNG32:" + str(paper),
        ], check=True)
        subprocess.run([
            "magick", "-size", "312x266", "xc:none", "-background", "none", "-fill", "#f8e8c7",
            "-font", str((FONT_DIR / "breakfast-note-title.ttf").resolve()), "-pointsize", "12",
            "-gravity", "northwest", "-annotate", "+29+15", "早点凑一单",
            "-fill", "#974831", "-font", str(args.font.resolve()), "-pointsize", "88",
            "-gravity", "north", "-annotate", "+0+60", TEXT,
            "-stroke", "#a55138", "-strokewidth", "1.5", "-fill", "none",
            "-draw", "bezier 88,204 122,212 177,212 228,198",
            "PNG32:" + str(writing),
        ], check=True)
        subprocess.run([
            "magick", str(paper), str(writing), "-compose", "over", "-composite",
            "-background", "none", "-rotate", "-4", "-trim", "+repage",
            "-bordercolor", "none", "-border", "4", "PNG32:" + str(args.output),
        ], check=True)


if __name__ == "__main__":
    main()
