# MessageBit 📩

A Windows desktop app for reading, archiving, sending, and managing SMS on the **Neterbit NWR-945X** MiFi modem — turning the modem's raw SMS API into a Telegram-style messaging client.

> 文A زبان: [فارسی](README.fa.md)

Two problems it solves: the modem's 100-message memory cap (messages are drained into a local archive), and its flat one-message-at-a-time view — instead of each message shown separately, every message with a given contact or person is brought together in a single conversation page.

## ✨ Features

- 💬 Grouped conversations with custom avatars (solid/gradient background, border, 3D "memoji", or cropped photo), unread counters, and Jalali dates
- 🔍 Global full-text search (FTS5 trigram) with Persian normalization, plus in-chat search
- 📁 Custom folders/tabs, pin / mute / block, and per-message read tracking
- 🌍 Bilingual Persian/English with instant switch and RTL/LTR support
- 🔔 Custom Telegram-style corner notifications (Windows toast as fallback)
- 🎨 Light/dark theme following the system, accent color picker, and chat wallpaper
- 🛎️ System tray, single-instance, and a background poller with adaptive backoff

## 🧱 Architecture

Three independent layers: protocol client, storage/service, and a FastAPI UI served inside a native pywebview window.

```
messagebit/
  app.py          entry point: uvicorn server + poller + pywebview window + tray
  winutil.py      all win32/ctypes helpers
  config.py       settings and %APPDATA%\MessageBit paths
  i18n.py         backend string translation
  core/
    protocol.py   protocol client, UCS2, retry/backoff, Persian normalization
    mock.py       simulated modem for device-free development
  service/
    store.py      SQLite: messages, contacts, folders, avatars, FTS5
    poller.py     background loop: fetch, drain, outbox sync
    presence.py   "is the user present?" logic for notification decisions
  ui/
    server.py     FastAPI endpoints + template/static serving
    templates/    index.html (dynamic lang/dir), notify.html
    static/       vanilla JS (10 files), style.css
  assets/memoji/  263 categorized memoji + index.json
  tests/          82 tests (core + store + server)
```

## 🚀 Requirements

Dependency management and builds use [uv](https://docs.astral.sh/uv/). Install:

```
powershell -c "irm https://astral.sh/uv/install.ps1 | iex"
```

The single source of truth for dependencies is `pyproject.toml` + `uv.lock`.

## ▶️ Run (development)

```
uv run python app.py                       real modem
set USE_MOCK=true & uv run python app.py    simulated modem
```

Or double-click `run.bat`, which runs `uv sync` and launches the app.

## 📦 Build

`build.bat` asks for the build mode first, then the version:

```
build.bat onedir 1.8.0     ->  dist\MessageBit\MessageBit.exe    folder, recommended for distribution
build.bat onefile 1.8.0    ->  dist\MessageBit.exe               single portable file
```

- **onedir** — the whole `dist\MessageBit` folder moves together; the exe depends on `_internal`. Recommended for distribution.
- **onefile** — one self-contained exe, easy to move around. Slightly slower first launch and a bit more prone to antivirus false positives.

Data lives in `%APPDATA%\MessageBit` (no admin needed), so swapping the exe keeps your archive.

## ⚙️ Configuration

Read from `%APPDATA%\MessageBit\config.json` or environment variables (see `.env.example`). Key settings:

- `language` — UI language (`fa` / `en`)
- `poll_interval` — poll interval in seconds
- `auto_delete` — auto-clear modem memory when the cap is reached
- `keep_on_device` — how many recent messages to keep before draining
- `use_mock` — run against the simulated modem

## 🔒 Security

- Server binds to `127.0.0.1` only; not reachable from the network.
- A random token is generated per run; every `/api` call requires it (CSRF and DNS-rebinding protection).
- Host and Origin headers are validated; non-local requests are rejected.
- Auto-docs (`/docs`, `/openapi.json`) are disabled; message content is never logged.
- Keep the modem on trusted Wi-Fi and never expose it to the internet — its firmware is insecure on the device side, outside this app's control.

## 📡 Device notes

All SMS operations go through a single modem endpoint (`xml_action.cgi ... json_message_set`) authenticated with HTTP Digest. Persian text is UCS2-hex encoded. Memory caps: 100 received, 50 sent, 15 SIM — the poller drains them into the local archive.

Send status (✓) is reliable ("delivered to network"), but the firmware exposes no real delivery receipt, so ✓✓ is not guaranteed. See `core/protocol.py` for details.

## 🧪 Testing

```
uv run pytest tests/     82 tests (core + store + server)
```

## 🎨 Change the app icon

Put a square PNG named `source.png` in `assets/`, then:

```
python make_icons.py
```

This generates a multi-size `assets/icon.ico` (16–256) and `assets/icon.png` for the tray. Rebuild afterward.

## 📄 License

Released under the MIT License — free to use, provided the copyright and license notice are retained. See [LICENSE](LICENSE).
