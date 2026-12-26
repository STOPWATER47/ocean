# Security notes

## Secrets stay out of git

- Real settings live in `.env` (backend) and `web/.env.local` (Next.js). Both are ignored by git.
  Copy `.env.example` / `web/.env.example` and fill in your own values.
- Never put a key in `NEXT_PUBLIC_*` variables or in `docs/` files: everything there is sent to every visitor's browser.
- `OLLAMA_API_KEY` is only needed for a hosted Ollama-compatible endpoint. Local Ollama needs no key.
- If a key was ever committed, rotate it at the provider first. Deleting the file in a new commit does not remove it from history.

## Before putting the API on a public server

| Setting | Public server value | Why |
| --- | --- | --- |
| `ALLOWED_ORIGINS` | only your front-end URL(s) | other websites cannot call the API from a visitor's browser |
| `ENABLE_DOCS` | `false` | hides Swagger and the internal Ollama address in `/health` |
| `MAX_UPLOAD_MB` | 20 or less | uploads are read in chunks and refused past the limit |
| `MAX_IMAGE_PIXELS` | 60000000 | refuses decompression-bomb images |

The API has no login. Anyone who can reach it can upload images and read results, and uploaded
images are served under `/uploads/`. Run it behind a reverse proxy with HTTPS and, if it must be
public, add authentication and rate limiting there.

## Front-end demo (`docs/`)

- Static files only, no keys. Data is sample data; photos chosen by a visitor stay in their own browser (localStorage).
- A Content-Security-Policy meta tag limits scripts to this site and cdn.jsdelivr.net. Leaflet and Pretendard are pinned with SRI hashes.
- Responses from the detection server are treated as untrusted: ids, classes, numbers and image URLs are checked before they reach the page.
