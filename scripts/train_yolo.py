from __future__ import annotations

import argparse
import shutil
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser(description="Train YOLO11 on the 3-class marine litter dataset.")
    parser.add_argument("--data", type=Path, default=Path("data/marine_litter_3class/data.yaml"))
    parser.add_argument("--model", default="yolo11n.pt")
    parser.add_argument("--epochs", type=int, default=30)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--batch", type=int, default=8)
    parser.add_argument("--device", default="cpu", help="cpu or 0 for CUDA")
    parser.add_argument("--project", default="runs")
    parser.add_argument("--name", default="marine3_yolo11n")
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()

    if not args.data.exists():
        raise SystemExit(f"Missing data.yaml: {args.data}")

    from ultralytics import YOLO

    model = YOLO(args.model)
    results = model.train(
        data=str(args.data),
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        device=args.device,
        project=args.project,
        name=args.name,
        workers=args.workers,
        exist_ok=True,
        seed=42,
        patience=10,
        pretrained=True,
        amp=args.device != "cpu",
        cache=False,
        verbose=True,
    )

    save_dir = Path(getattr(results, "save_dir", Path(args.project) / args.name))
    best = save_dir / "weights" / "best.pt"
    if not best.exists():
        raise SystemExit(f"Training finished but best.pt not found at {best}")

    target = Path("weights/best.pt")
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(best, target)
    print(f"best checkpoint copied to {target.resolve()}")
    print("Set YOLO_WEIGHTS to this path (default already points to weights/best.pt).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
