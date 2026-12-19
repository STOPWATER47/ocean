from __future__ import annotations

from collections import Counter
from pathlib import Path
from typing import Iterable, Sequence

from PIL import Image, ImageDraw, ImageFont

from .schemas import Detection, SeverityAssessment

CLASS_COLORS: dict[str, tuple[int, int, int]] = {
    "PET bottle": (32, 112, 255),
    "Polystyrene/Styrofoam": (255, 138, 0),
    "Other": (145, 152, 148),
    "Net": (208, 56, 44),
    "Buoy": (0, 156, 122),
}
CLASS_ABBR: dict[str, str] = {
    "PET bottle": "PET",
    "Polystyrene/Styrofoam": "FOAM",
    "Other": "OTHER",
    "Net": "NET",
    "Buoy": "BUOY",
}


def _font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
        if bold
        else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]
    for candidate in candidates:
        try:
            return ImageFont.truetype(candidate, size=size)
        except OSError:
            continue
    return ImageFont.load_default()


def _fit_font(
    draw: ImageDraw.ImageDraw,
    text: str,
    max_width: int,
    start_size: int,
    bold: bool = False,
) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    size = max(10, start_size)
    while size > 10:
        font = _font(size, bold=bold)
        if draw.textlength(text, font=font) <= max_width:
            return font
        size -= 1
    return _font(10, bold=bold)


def _draw_label(
    draw: ImageDraw.ImageDraw,
    xy: tuple[float, float],
    text: str,
    color: tuple[int, int, int],
    font: ImageFont.FreeTypeFont | ImageFont.ImageFont,
    image_width: int,
) -> None:
    x, y = xy
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    pad = 4
    x = max(2, min(x, image_width - tw - 2 * pad - 2))
    y = max(2, y)
    draw.rectangle([x, y, x + tw + 2 * pad, y + th + 2 * pad], fill=color)
    draw.text((x + pad, y + pad - bbox[1]), text, font=font, fill=(255, 255, 255))


def _mask_overlay(
    size: tuple[int, int],
    mask_polygons: Sequence[Sequence[tuple[float, float]]] | None,
    detections: Sequence[Detection],
) -> Image.Image | None:
    if not mask_polygons:
        return None
    overlay = Image.new("RGBA", size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    drawn = 0
    for index, polygon in enumerate(mask_polygons):
        if not polygon or len(polygon) < 3:
            continue
        class_name = detections[index].class_name if index < len(detections) else "Other"
        color = CLASS_COLORS.get(class_name, CLASS_COLORS["Other"])
        points = [(float(x), float(y)) for x, y in polygon]
        draw.polygon(points, fill=(*color, 80), outline=(*color, 190))
        drawn += 1
    return overlay if drawn else None


def draw_annotations(
    image_path: str | Path,
    detections: Sequence[Detection],
    severity: SeverityAssessment,
    surface_type: str,
    out_path: str | Path,
    observation_id: str = "",
    mask_polygons: Sequence[Sequence[tuple[float, float]]] | None = None,
    mask_out_path: str | Path | None = None,
) -> tuple[int, int]:
    image = Image.open(image_path).convert("RGB")
    width, height = image.size

    overlay = _mask_overlay((width, height), mask_polygons, detections)
    if overlay is not None:
        image = Image.alpha_composite(image.convert("RGBA"), overlay).convert("RGB")
        if mask_out_path:
            Path(mask_out_path).parent.mkdir(parents=True, exist_ok=True)
            overlay.save(mask_out_path, format="PNG")

    draw = ImageDraw.Draw(image)
    border_width = max(3, min(width, height) // 250)
    label_size = max(13, min(24, int(min(width, height) / 40)))
    label_font = _font(label_size, bold=True)

    for detection in detections:
        x1, y1, x2, y2 = detection.box
        color = CLASS_COLORS.get(detection.class_name, CLASS_COLORS["Other"])
        draw.rectangle([x1, y1, x2, y2], outline=color, width=border_width)
        abbreviation = CLASS_ABBR.get(detection.class_name, "OTHER")
        _draw_label(
            draw,
            (x1 + 2, max(2, y1 - label_size - 10)),
            f"{abbreviation} {detection.confidence:.2f}",
            color,
            label_font,
            width,
        )

    header_height = max(42, min(82, height // 14))
    header = (
        f"{observation_id or 'OBS'}  |  severity {severity.score:.0f}/100 "
        f"{severity.level.value.upper()}  |  {surface_type}  |  {len(detections)} objects"
    )
    header_font = _fit_font(
        draw,
        header,
        max_width=width - 28,
        start_size=max(14, min(28, width // 50)),
        bold=True,
    )
    draw.rectangle([0, 0, width, header_height], fill=(12, 24, 23))
    draw.text((14, max(8, (header_height - 24) // 2)), header, font=header_font, fill=(235, 245, 241))

    counts = Counter(d.class_name for d in detections)
    legend_items = list(counts.items())
    if not legend_items:
        legend_items = [("Other", 0)]
    legend_height = max(34, label_size + 18)
    draw.rectangle([0, height - legend_height, width, height], fill=(12, 24, 23))
    x = 14
    legend_font = _font(max(12, label_size - 2), bold=False)
    for class_name, count in legend_items:
        color = CLASS_COLORS.get(class_name, CLASS_COLORS["Other"])
        draw.rectangle([x, height - legend_height + 10, x + 10, height - legend_height + 20], fill=color)
        text = f"{CLASS_ABBR.get(class_name, class_name)} {count}"
        draw.text((x + 16, height - legend_height + 6), text, font=legend_font, fill=(235, 245, 241))
        x += 20 + int(draw.textlength(text, font=legend_font))
        if x > width - 80:
            break

    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    image.save(out, format="JPEG", quality=92, optimize=True)
    return width, height


def mask_polygons_to_lists(
    polygons: Iterable[Iterable[Sequence[float]]] | None,
) -> list[list[tuple[float, float]]]:
    if not polygons:
        return []
    result: list[list[tuple[float, float]]] = []
    for polygon in polygons:
        points = [(float(point[0]), float(point[1])) for point in polygon]
        if len(points) >= 3:
            result.append(points)
    return result
