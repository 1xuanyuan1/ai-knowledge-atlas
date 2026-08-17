#!/usr/bin/env python3
"""Remove Bitto's green chroma background and center the result on a square canvas."""

from __future__ import annotations

import argparse
import math
import statistics
from pathlib import Path

from PIL import Image


def remove_chroma(source: Path, destination: Path) -> None:
    image = Image.open(source).convert("RGBA")
    output = Image.new("RGBA", image.size)
    source_pixels = image.load()
    output_pixels = output.load()

    edge_samples: list[tuple[int, int, int]] = []
    sample_size = 24
    for y in range(image.height):
        for x in range(image.width):
            if x < sample_size or y < sample_size or x >= image.width - sample_size or y >= image.height - sample_size:
                red, green, blue, _ = source_pixels[x, y]
                edge_samples.append((red, green, blue))
    target = tuple(round(statistics.median(pixel[channel] for pixel in edge_samples)) for channel in range(3))

    for y in range(image.height):
        for x in range(image.width):
            red, green, blue, _ = source_pixels[x, y]
            distance = math.sqrt((red - target[0]) ** 2 + (green - target[1]) ** 2 + (blue - target[2]) ** 2)
            green_dominant = green > red * 1.18 and green > blue * 1.08
            if distance <= 26:
                alpha = 0
            elif distance < 112 and green_dominant:
                alpha = round(255 * (distance - 26) / 86)
            else:
                alpha = 255
            if alpha < 255:
                green = min(green, round(max(red, blue) * 1.08 + 12))
            output_pixels[x, y] = (red, green, blue, alpha)

    alpha_channel = output.getchannel("A")
    bbox = alpha_channel.getbbox()
    if not bbox:
        raise RuntimeError(f"No foreground remained after chroma removal: {source}")

    padding = 28
    left = max(0, bbox[0] - padding)
    top = max(0, bbox[1] - padding)
    right = min(output.width, bbox[2] + padding)
    bottom = min(output.height, bbox[3] + padding)
    cropped = output.crop((left, top, right, bottom))
    max_size = 940
    cropped.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    canvas.alpha_composite(cropped, ((1024 - cropped.width) // 2, (1024 - cropped.height) // 2))
    destination.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(destination, "PNG", optimize=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    remove_chroma(args.source, args.destination)


if __name__ == "__main__":
    main()
