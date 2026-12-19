from __future__ import annotations

import argparse
import random
import shutil
from collections import Counter, defaultdict
from pathlib import Path

import yaml

TARGET_NAMES = ["PET bottle", "Polystyrene/Styrofoam", "Other"]


def map_class(name: str) -> str:
    text = name.lower().replace("_", " ").replace("-", " ")
    if "bottle" in text:
        return "PET bottle"
    if "poly" in text or "styro" in text or "foam" in text:
        return "Polystyrene/Styrofoam"
    return "Other"


def load_names(data_yaml: Path) -> list[str]:
    data = yaml.safe_load(data_yaml.read_text(encoding="utf-8"))
    names = data.get("names", [])
    if isinstance(names, dict):
        return [str(names[key]) for key in sorted(names, key=lambda x: int(x))]
    return [str(item) for item in names]


def group_key(image_path: Path) -> str:
    # Roboflow exports look like DJI_0001_JPG.rf.<hash>.jpg or frame0_jpg.rf.<hash>.jpg.
    return image_path.name.split(".rf.")[0]


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Remap the Roboflow Marine Litter dataset to 3 classes and re-split by image group."
    )
    parser.add_argument("--src", type=Path, required=True, help="Extracted dataset root with data.yaml")
    parser.add_argument("--dst", type=Path, default=Path("data/marine_litter_3class"))
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--train-ratio", type=float, default=0.70)
    parser.add_argument("--val-ratio", type=float, default=0.15)
    args = parser.parse_args()

    src = args.src.expanduser().resolve()
    dst = args.dst.expanduser().resolve()
    data_yaml = src / "data.yaml"
    if not data_yaml.exists():
        raise SystemExit(f"Missing {data_yaml}")
    if dst == src or src in dst.parents:
        raise SystemExit("Destination must not be inside the source dataset")

    source_names = load_names(data_yaml)
    print(f"source classes: {source_names}")
    target_index = {name: index for index, name in enumerate(TARGET_NAMES)}
    source_map = {index: map_class(name) for index, name in enumerate(source_names)}
    print(f"mapping: { {source_names[i]: source_map[i] for i in source_map} }")

    groups: dict[str, list[tuple[Path, Path]]] = defaultdict(list)
    for split in ("train", "valid", "test"):
        image_dir = src / split / "images"
        label_dir = src / split / "labels"
        if not image_dir.exists():
            continue
        for image_path in sorted(image_dir.iterdir()):
            if image_path.suffix.lower() not in {".jpg", ".jpeg", ".png", ".bmp", ".webp"}:
                continue
            label_path = label_dir / f"{image_path.stem}.txt"
            groups[group_key(image_path)].append((image_path, label_path))

    if not groups:
        raise SystemExit("No images found under train/valid/test")

    keys = sorted(groups)
    random.Random(args.seed).shuffle(keys)
    total = len(keys)
    train_end = max(1, int(total * args.train_ratio))
    val_end = max(train_end + 1, int(total * (args.train_ratio + args.val_ratio)))
    split_keys = {
        "train": keys[:train_end],
        "valid": keys[train_end:val_end],
        "test": keys[val_end:],
    }
    print(f"groups: {total}  split groups: { {k: len(v) for k, v in split_keys.items()} }")

    for name in ("train", "valid", "test"):
        (dst / "images" / name).mkdir(parents=True, exist_ok=True)
        (dst / "labels" / name).mkdir(parents=True, exist_ok=True)

    split_image_counts = Counter()
    class_counts: dict[str, Counter] = {name: Counter() for name in split_keys}

    for split, group_keys in split_keys.items():
        for key in group_keys:
            for image_path, label_path in groups[key]:
                target_image = dst / "images" / split / image_path.name
                target_label = dst / "labels" / split / f"{image_path.stem}.txt"
                shutil.copy2(image_path, target_image)

                lines_out: list[str] = []
                if label_path.exists():
                    for line in label_path.read_text(encoding="utf-8", errors="replace").splitlines():
                        parts = line.split()
                        if len(parts) < 5:
                            continue
                        try:
                            source_class = int(float(parts[0]))
                        except ValueError:
                            continue
                        target_name = source_map.get(source_class, "Other")
                        target_id = target_index[target_name]
                        lines_out.append(" ".join([str(target_id)] + parts[1:5]))
                        class_counts[split][target_name] += 1
                target_label.write_text("\n".join(lines_out) + ("\n" if lines_out else ""), encoding="utf-8")
                split_image_counts[split] += 1

    data = {
        "path": str(dst),
        "train": "images/train",
        "val": "images/valid",
        "test": "images/test",
        "names": TARGET_NAMES,
    }
    (dst / "data.yaml").write_text(
        yaml.safe_dump(data, allow_unicode=True, sort_keys=False),
        encoding="utf-8",
    )

    print("images per split:", dict(split_image_counts))
    for split in ("train", "valid", "test"):
        print(f"  {split} boxes:", dict(class_counts[split]))
    print(f"wrote: {dst / 'data.yaml'}")
    print("License reminder: check the source dataset terms before redistributing images or labels.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
