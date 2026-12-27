# Deploy — Marine Litter AI

Hai phần, deploy riêng:

| Phần | Công nghệ | Nơi chạy | RAM cần |
|---|---|---|---|
| Backend | FastAPI + YOLO `best.pt` (Docker) | Render / Railway / Hugging Face Spaces / VPS | ≥ 1 GB (2 GB an toàn) |
| Frontend | Next.js 16 (`web/`) | Vercel (hoặc static trên VPS) | — |
| VLM | Ollama Cloud | gọi từ backend, key nằm ở server | — |

> Đã có sẵn `Dockerfile` (CPU-only torch) và `.dockerignore`. `best.pt` (19 MB) đã nằm
> trong git nên image tự có checkpoint.

---

## 0. Chuẩn bị

1. Commit + push các thay đổi hiện tại lên GitHub (repo `STOPWATER47/ocean`):

```bash
git add .
git status                 # marine_litter_dataset.zip giờ đã bị ignore
git commit -m "Vision/detector workspaces, cloud VLM, new UI, deploy files"
git push origin main
```

2. Chuẩn bị secret (không commit):
   - `OLLAMA_API_KEY` (key Ollama Cloud)
   - `OLLAMA_BASE_URL=https://ollama.com`
   - `OLLAMA_MODEL=gemma4:31b` (hoặc model khác trong dropdown VLM)

3. Kiểm tra `.env` **không** nằm trong repo (đã ignore). Nếu key từng bị dán ở đâu
   công khai, tạo key mới trong tài khoản Ollama.

---

## 1. Backend — Render (khuyến nghị, cùng một dashboard với FE)

1. Render → **New → Web Service** → chọn repo GitHub.
2. Cấu hình:
   - **Language/Runtime:** Docker
   - **Dockerfile Path:** `./Dockerfile`
   - **Health Check Path:** `/health`
   - **Instance:** Starter (2 GB) là an toàn. Free (512 MB) **có thể OOM** vì torch +
     YOLO; nếu thử Free mà service restart liên tục thì nâng gói.
3. **Environment** (Secret/Env Var):

```dotenv
OLLAMA_BASE_URL=https://ollama.com
OLLAMA_API_KEY=<key>
OLLAMA_MODEL=gemma4:31b
OLLAMA_FALLBACK_MODEL=minimax-m3.1-flash
OLLAMA_TIMEOUT=240
DETECTOR_MODE=custom
YOLO_WEIGHTS=/app/weights/best.pt
YOLO_DEVICE=cpu
YOLO_IMGSZ=1024
ENABLE_DOCS=false
MAX_UPLOAD_MB=20
ALLOWED_ORIGINS=https://<ten-fe>.vercel.app
DATA_DIR=/var/data
OUTPUT_DIR=/var/data/outputs
DB_PATH=/var/data/app.db
```

4. **Disk** (giữ SQLite + ảnh upload/annotate qua các lần deploy):
   - Name: `data`, Mount Path: `/var/data`, Size: 1 GB.
   - Không có disk thì mọi observation mất sau restart/redeploy (app vẫn chạy).
5. Deploy. URL dạng `https://marine-litter-api.onrender.com`.
6. Kiểm tra:

```bash
curl https://<backend>/health
# {"status":"ok", ... "detector_mode":"custom" ...}
```

Lần detect đầu tiên sẽ nạp model (~5–15 s trên CPU của host), sau đó nhanh hơn.

---

## 2. Frontend — Vercel

1. Vercel → **Add New → Project** → import cùng repo.
2. **Root Directory:** `web` (Vercel tự nhận Next.js; không cần chỉnh build).
3. **Environment Variables** (Production + Preview):
   `NEXT_PUBLIC_API_BASE_URL=https://<backend>` (không có dấu `/` ở cuối)
   - Biến này được **nhúng vào bundle lúc build**; đổi URL phải redeploy.
4. Deploy → URL `https://<ten-fe>.vercel.app`.

---

## 3. Nối CORS (bắt buộc)

Backend chỉ cho phép các origin trong `ALLOWED_ORIGINS`. Sau khi có domain Vercel:

1. Render → Environment → sửa:
   `ALLOWED_ORIGINS=https://<ten-fe>.vercel.app`
   (thêm cả preview nếu cần, phân tách bằng dấu phẩy; không có wildcard).
2. **Manual Deploy → Clear build cache & deploy** (hoặc restart service).
3. Mở web, upload ảnh mẫu → Analyze. Nếu FE báo "Cannot reach the API" thì kiểm tra:
   URL backend trong Vercel env, CORS origin, service backend còn sống.

---

## 4. Kiểm tra sau deploy

- [ ] `GET /health` trả `online`, `detector_mode: custom`, `ollama_reachable: true`
- [ ] Trang Vercel mở được, theme sáng/tối, 3 tab Pipeline / Detector / VLM
- [ ] Detector tab chạy `best.pt`, ra box + severity
- [ ] Pipeline: Analyze → detect → recommendation (VLM cloud trả trong vài giây)
- [ ] VLM tab: gọi model, Draw boxes ra box
- [ ] Reload trang sau vài phút: history còn (nếu đã gắn disk)
- [ ] `/docs` trả 404 khi `ENABLE_DOCS=false` (đúng như mong muốn)

---

## Phương án khác

### Hugging Face Spaces (free, nhiều RAM)

- Tạo **Space → Docker**, trỏ tới repo (hoặc push thêm remote `space`).
- `README.md` của Space cần metadata:

```yaml
---
title: Marine Litter API
sdk: docker
app_port: 8000
---
```

- Thêm secrets như trên; **persistent storage** là gói trả phí, nếu không dữ liệu reset.
- Space ngủ sau thời gian không dùng → request đầu chậm (cold start 30–60 s).
- Vẫn dùng Vercel cho FE và cập nhật `ALLOWED_ORIGINS`.

### VPS (một máy, cùng origin)

- Build backend: `docker build -t marine-api .` + chạy với `--env-file`.
- FE: `npm ci && npm run build && npm start` sau reverse proxy **Caddy/Nginx** (TLS tự động).
- Có thể mount một volume cho `/var/data`; đặt `NEXT_PUBLIC_API_BASE_URL` trỏ domain API.
- Ưu: kiểm soát toàn bộ, không cold start. Nhược: tự vá OS, tự TLS.

### Chỉ deploy landing `docs/`

`docs/` là site tĩnh độc lập; có thể bật GitHub Pages cho thư mục này nếu cần
(`ALLOWED_ORIGINS` đã có `https://stopwater47.github.io`).

---

## Bảo mật — đọc trước khi public

- **API chưa có authentication.** Ai biết URL đều gọi được `/api/vision/test` và tiêu
  key Ollama Cloud. CORS chỉ chặn trình duyệt, không chặn `curl`. Với demo công khai nên:
  - thêm rate limit theo IP (middleware), hoặc
  - token dùng chung + Cloudflare Turnstile, hoặc
  - giới hạn thời gian demo rồi tắt service.
- Giữ `ENABLE_DOCS=false` trên môi trường public.
- Không đặt `OLLAMA_API_KEY` trong biến `NEXT_PUBLIC_*` — mọi biến đó đều lộ ra trình duyệt.
- Upload đã giới hạn `MAX_UPLOAD_MB` và `MAX_IMAGE_PIXELS`; giữ nguyên khi public.
- Nếu key từng bị commit/lộ, rotate key trong tài khoản Ollama.

## Lưu ý vận hành

- **RAM:** torch + ultralytics + YOLO11s; 512 MB dễ OOM, 1 GB tối thiểu, 2 GB an toàn.
- **Cold start:** free tier ngủ → 30–60 s cho request đầu; model YOLO nạp lazy.
- **Dữ liệu:** `DATA_DIR` (DB + uploads) và `OUTPUT_DIR` (ảnh annotate) phải nằm trên
  volume nếu muốn giữ lịch sử; nếu không, ảnh history sẽ 404 sau restart.
- **Docker image** ~1.5 GB (torch CPU); build lần đầu 5–10 phút.
- **FE build** cần Node ≥ 20 (Vercel mặc định đáp ứng).

## Chạy Docker tại máy (kiểm tra trước khi deploy)

```bash
docker build -t marine-litter-api .
docker run --rm -p 8000:8000 --env-file .env marine-litter-api
curl http://127.0.0.1:8000/health
```

`.env` local đã có `OLLAMA_BASE_URL`, `OLLAMA_API_KEY`, `OLLAMA_MODEL`; Dockerfile đặt
sẵn `DETECTOR_MODE=custom` và `YOLO_WEIGHTS=/app/weights/best.pt`.
