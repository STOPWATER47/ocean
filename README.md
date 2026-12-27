# Marine Litter AI — local pipeline

Local multi-model pipeline for marine litter detection and recommendation:

```
drone image
   │
   ▼
YOLO detector (boxes / optional masks)
   │  detections JSON + annotated image
   ▼
severity engine (rule-based score 0–100 + level + factors)
   │  severity JSON
   ▼
Ollama vision model (annotated image + detection JSON + severity JSON + context)
   │
   ▼
recommendation JSON
(priority, severity explanation, spatial summary, hotspots, actions, safety, caveats)
```

The LLM **may look at the annotated image** to describe spatial distribution and access
risks, but it **must not re-count objects or create new boxes**. Counts and boxes come
from the detector. Every spatial claim should reference a `detection_id` or a boxed/masked
region.

## 1. Quick start

The repository already contains a `.venv` created for this machine. If you recreate it:

```bash
python -m venv .venv
.venv/Scripts/python -m pip install --upgrade pip
.venv/Scripts/pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
.venv/Scripts/pip install -r requirements.txt
```

On Linux/macOS use `.venv/bin/python` and `.venv/bin/pip`.

### Ollama

Local Ollama usually does not need an API key:

```bash
ollama pull gemma3:4b
ollama list
```

`qwen2.5vl:7b` is stronger at visual localization and structured JSON but needs more RAM.
`llama3.2-vision:11b` is heavier. Choose one and set `OLLAMA_MODEL`.

On a small laptop, keep `OLLAMA_NUM_GPU=0` to avoid the 2 GB VRAM limit. A local
`gemma3:4b` recommendation can take **~3 minutes on CPU** because it generates a full
JSON with the annotated image. The API caches the last recommendation: a second
`POST /recommend` returns immediately; add `?force=true` to regenerate. For a live demo,
precompute one result or use a hosted endpoint. `OLLAMA_TIMEOUT=240` gives the local
model enough room; the first call is the slow one.

If you use a hosted Ollama-compatible endpoint, set in `.env`:

```dotenv
OLLAMA_BASE_URL=https://your-ollama-endpoint
OLLAMA_API_KEY=...
OLLAMA_MODEL=...
```

The client sends `Authorization: Bearer <key>` when a key is present. Never commit `.env`.

### Run one image without the API

```bash
.venv/Scripts/python run_demo.py data/samples/water_01.jpg --surface water --segment DEMO-01
```

Detector only (no LLM call):

```bash
.venv/Scripts/python run_demo.py data/samples/water_02.jpg --surface water --no-ollama
```

The command writes:

```
outputs/demo_<id>/
  annotated.jpg
  masks.png            # only when the detector returns masks
  input.json           # exact JSON sent to Ollama
  recommendation.json  # if Ollama was enabled
```

### Run the API

```bash
.venv/Scripts/python -m uvicorn app.main:app --reload --port 8000
```

Open <http://127.0.0.1:8000/docs> for Swagger UI.

### Run the web UI (Next.js)

Keep FastAPI running on port 8000, then in a second terminal:

```bash
cd web
npm install
npm run dev
```

Open <http://localhost:3000>.

The UI is a local operator workspace, not a marketing page:

- drag/drop or sample-image picker;
- survey context (segment, surface, days since collection, wind, tide, sensitive zone);
- annotated image toggle, severity gauge, detection table;
- recommendation cards: priority, spatial summary, hotspots, actions, equipment,
  safety, data quality, uncertainties, raw JSON;
- recent observations; click one to reopen its stored detection/recommendation;
- **Detector** tab: run the trained checkpoint (`weights/best.pt`) on one image, with a
  confidence slider and 640/1024 image size, and see the annotated boxes, classes and
  severity. Local CPU only; it does not create an observation;
- **VLM** tab: send one image straight to the Ollama vision model with an
  editable prompt, optional JSON output and a token cap, and read the raw answer.
  No detector, no severity score, no stored observation — useful for judging a model
  before trusting it in the pipeline. With **Draw boxes**, the model localizes litter
  itself (0–1000 coordinates, normalized server-side) and the boxes are drawn on the
  preview with a legend; the main pipeline still takes its boxes from YOLO;
- light/dark theme toggle (the choice is remembered in the browser; `?theme=light`
  forces one without saving).

Workspaces are deep-linkable: `#pipeline`, `#detector`, `#vlm`, and a stored record via
`?observation=obs_xxxxxxxxxxxx`.

`web/.env.local` points at `http://127.0.0.1:8000` by default. If FastAPI uses another
port/host, copy `web/.env.example` to `web/.env.local` and change
`NEXT_PUBLIC_API_BASE_URL`. The first analyze call loads YOLO-World; the first
recommendation on CPU can take 2–4 minutes. Later `/recommend` calls use the server-side
cache; use the refresh button in the recommendation header to regenerate.

The Next.js app lives in `web/` and the Python pipeline remains in `app/`; they only
communicate through the FastAPI URL.

Flow:

1. `POST /api/observations` — upload image + segment/context fields.
2. `POST /api/observations/{id}/detect` — YOLO + severity + annotated image.
3. `POST /api/observations/{id}/recommend` — Ollama vision + JSON schema.

Side channel for model testing: `POST /api/vision/test` takes an image plus
`prompt`, optional `model`, `format_json`, `want_boxes` and `num_predict`, and returns
the model's raw answer with latency and token counts; with `want_boxes` it also returns
normalized boxes parsed from the model's JSON. Nothing is persisted.

`POST /api/detector/test` runs the trained checkpoint on an image (`conf`, `imgsz`),
draws the boxes into `outputs/detector_<id>/annotated.jpg` and returns the detections
with severity. It stores nothing in the observations table.
4. `GET /api/observations/{id}` — full record.
5. `POST /api/observations/{id}/feedback` — store a correction.

Example upload:

```bash
curl -X POST http://127.0.0.1:8000/api/observations \
  -F "file=@data/samples/water_01.jpg" \
  -F "segment_id=GN-07" \
  -F "surface_type=water" \
  -F "days_since_collection=9" \
  -F "wind_ms=6" \
  -F "wind_dir=NE" \
  -F "sensitive_zone=false" \
  -F "weight_calibrated=false"
```

Use the returned `observation_id` for `/detect` and `/recommend`.

## 2. Detector modes

`DETECTOR_MODE` controls loading:

| Mode | Behaviour |
|---|---|
| `world` (default) | YOLO-World with marine-litter text prompts. First run downloads weights. |
| custom | If `weights/best.pt` exists, load it. This is the model you train in section 3. |
| fallback | COCO `yolo11n.pt`; keeps only COCO `bottle` → `PET bottle`. This is a smoke-test fallback, **not** a marine-litter model. |

The detector logs which model it loaded. If YOLO-World fails, it falls back to custom
weights and then to COCO. The pipeline still runs, but detection quality will be limited
until you train or provide a marine checkpoint.

## 3. Dataset and training

The sample images come from the Marine Litter Dataset (Zenodo 10993447), a 5-class
floating-litter set. The extracted copy is under `data/raw/marine_litter` (ignored by git).
Check its license before redistributing images or labels.

The Roboflow split is not reliable: its test split has no `bottles` boxes and very few
`masks`. `scripts/prepare_dataset.py` remaps 5 classes → 3 classes and re-splits **by
image group**, not by random image, to avoid leakage.

```bash
.venv/Scripts/python scripts/prepare_dataset.py \
  --src data/raw/marine_litter \
  --dst data/marine_litter_3class
```

Target taxonomy:

- `PET bottle`
- `Polystyrene/Styrofoam`
- `Other` (hardplastic, softplastic, masks, glass, metal, etc.)

Train on CPU (slow but works; reduce `--epochs` for a smoke test):

```bash
.venv/Scripts/python scripts/train_yolo.py \
  --data data/marine_litter_3class/data.yaml \
  --epochs 30 --imgsz 640 --batch 8 --device cpu
```

The script copies the best checkpoint to `weights/best.pt`. The detector prefers it on
the next run (`DETECTOR_MODE=world` tries YOLO-World first; set `DETECTOR_MODE=custom` if
you want to force your trained checkpoint).

## 4. Severity

`app/severity.py` computes an initial, deterministic score:

```
severity_score = 100 × clamp(
  0.30 × density_norm
+ 0.25 × hazard_weight
+ 0.15 × area_coverage
+ 0.15 × mean_confidence
+ 0.15 × context_risk
)
```

- `low 0–39`, `medium 40–64`, `high 65–84`, `critical 85–100`.
- `severity` = how serious the image is.
- `priority` = how urgently to act (SLA, resources, access).
- The LLM receives the score and factors; it explains the level, but does not invent a
  new score. If it disagrees by more than one level, it sets `needs_human_review`.

The weights are initial values. Calibrate on 20–30 human-scored images before trusting them.

## 5. LLM contract

The LLM receives:

- annotated image (base64 in Ollama `images`),
- detection JSON,
- severity JSON,
- context (`surface_type`, weather, wind, tide, days since collection, sensitive zone,
  `weight_calibrated`).

It returns the schema in `prompts/recommendation.schema.json`:

- `priority`, `priority_reason`
- `severity{level, reason, factors}`
- `summary`, `spatial_summary`, `hotspots[]`
- `recommended_actions[]`, `equipment[]`, `access_notes`, `recycling_notes`, `safety_notes[]`
- `data_quality`, `uncertainties[]`, `evidence_detection_ids[]`

`app/ollama_client.py` tries the JSON Schema in `format`, then `format: "json"`, then no
format. If all attempts fail, and `ALLOW_FALLBACK_RECOMMENDATION=true`, it returns a
rule-based fallback so the pipeline still completes; the API marks it `engine: "fallback"`.

## 6. Project layout

```
app/
  config.py          env + paths
  schemas.py         Pydantic contracts
  detector.py        lazy YOLO / YOLO-World wrapper
  severity.py        deterministic severity engine
  annotate.py        box/mask overlay + header/legend
  ollama_client.py   Ollama /api/chat + schema + fallback
  storage.py         SQLite persistence
  main.py            FastAPI endpoints
web/                 Next.js 16 operator UI (upload → detect → recommend)
prompts/
  system_prompt.md
  recommendation.schema.json
scripts/
  prepare_dataset.py 5→3 classes, group-aware split
  train_yolo.py      YOLO11 training + copy best.pt
data/
  samples/           three sample images from the Zenodo set
  raw/               extracted source dataset (gitignored)
run_demo.py          one-image CLI
```

## 7. Troubleshooting

- **`ollama list` is empty** — pull a vision model: `ollama pull gemma3:4b`.
- **401/403** — check `OLLAMA_API_KEY` and `OLLAMA_BASE_URL`. Local Ollama ignores keys.
- **Ollama is slow** — 4B–7B vision models on CPU can take 10–30+ seconds. Use
  `gemma3:4b`, lower `num_ctx`, or cache a demo result. The pipeline falls back if the
  call times out.
- **Detector fails / `bad allocation`** — YOLO-World and a 4B Ollama model compete for RAM.
  Run `ollama stop gemma3:4b` before detection, use a small custom `weights/best.pt`, or set
  `DETECTOR_MODE=coco` for a smoke test. The first YOLO-World run downloads weights and needs
  network.
- **JSON parse error** — the client retries with simpler `format`, then normalizes the
  response (action strings → objects, `verified` → `good`, missing fields filled from the
  severity engine/context). If it still fails, the fallback recommendation is returned with
  `needs_human_review: true`.
- **No detections** — the pipeline does **not** call the LLM, because a vision model can
  invent objects. It returns a deterministic “no detection / recheck” recommendation.
- **Disk space** — YOLO/Ultralytics and Ollama models are large. If the system drive is
  tight, point `OLLAMA_MODELS` to another drive before starting Ollama, and keep pip's
  cache/temp on a drive with space.

## 8. Limitations

- The sample model is not a field-validated Jeju/Vietnam detector. COCO fallback is a
  smoke test only.
- The dataset is 640×640 floating-litter imagery; it does not represent beach litter or
  high-altitude small objects.
- Severity weights are assumptions, not field-calibrated science.
- No weight-in-kg claims until a calibrated conversion is available.
- The LLM can describe spatial distribution, but its output must be checked by a human
  before dispatch.
