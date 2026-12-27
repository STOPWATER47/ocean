# Marine Litter AI — API + trained detector.
# Build:  docker build -t marine-litter-api .
# Run:    docker run --rm -p 8000:8000 --env-file .env marine-litter-api
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000 \
    OLLAMA_NUM_GPU=0 \
    DETECTOR_MODE=custom \
    YOLO_WEIGHTS=/app/weights/best.pt \
    YOLO_DEVICE=cpu \
    ENABLE_DOCS=false

# libgomp1 is needed by the CPU torch wheels; curl backs the health check.
RUN apt-get update \
 && apt-get install -y --no-install-recommends libgomp1 libglib2.0-0 curl \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt ./
# Keep the image CPU-only; the default wheel index would pull CUDA binaries.
# ultralytics pulls the GUI OpenCV build; there is no display here and it needs libGL.
RUN pip install --upgrade pip \
 && pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu \
 && pip install -r requirements.txt \
 && pip uninstall -y opencv-python \
 && pip install --no-deps --force-reinstall "opencv-python-headless>=4.9"

COPY app ./app
COPY prompts ./prompts
COPY best.pt ./weights/best.pt

RUN mkdir -p data/uploads outputs

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${PORT}/health" || exit 1

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
