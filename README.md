<h1 align="center">MessageBit 📩</h1>
<h3 align="center">A Windows desktop app that turns the Neterbit NWR-945X modem's raw SMS API into a Telegram-style messaging client.</h3>

<p align="center">文A زبان: <a href="README.fa.md">فارسی</a></p>

<p align="center" style="display:flex; gap:16px; justify-content:center; align-items:center">
<a href="https://www.python.org/" target="_blank"><img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/python/python-original-wordmark.svg" alt="Python" width="80px" height="80px"/></a>
<a href="https://fastapi.tiangolo.com/" target="_blank"><img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/fastapi/fastapi-original-wordmark.svg" alt="FastAPI" width="80px" height="80px"/></a>
<a href="https://www.sqlite.org/" target="_blank"><img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/sqlite/sqlite-original-wordmark.svg" alt="SQLite" width="80px" height="80px"/></a>
<a href="https://developer.mozilla.org/docs/Web/JavaScript" target="_blank"><img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/javascript/javascript-original.svg" alt="JavaScript" width="70px" height="70px"/></a>
</p>

## Overview

- [Overview](#overview)
- [Features](#features)
- [Setup](#setup)
- [Build](#build)
- [Run from source](#run-from-source)
- [Data and configuration](#data-and-configuration)
- [Security](#security)
- [Testing](#testing)
- [License](#license)
- [Bugs or Opinions](#bugs-or-opinions)

It solves two problems with the modem's built-in tool: the 100-message memory cap (messages are drained into a local archive), and the flat one-message-at-a-time view — instead of each message shown separately, every message with a given contact or person is brought together in a single conversation page.

## Features

- 💬 **Grouped conversations** with custom avatars (solid/gradient background, border, 3D "memoji", or cropped photo), unread counters, and Jalali dates.
- 🔍 **Global full-text search** (FTS5 trigram) with Persian normalization, plus in-chat search.
- 📁 **Folders and tabs**, pin / mute / block, and per-message read tracking.
- 🌍 **Bilingual Persian/English** with instant switch and RTL/LTR support.
- 🔔 **Custom Telegram-style notifications** in the screen corner (Windows toast as fallback).
- 📋 **Copy from messages**: select any part of a message (such as a code) or copy it all from the right-click menu.
- 📇 **Import from Google Contacts** (CSV or vCard export): only new numbers are added, contacts you already have are never changed.
- 🔄 **Refresh control**: check now, manual only, smart, or a fixed interval from every second to every minute.
- 🎨 **Light/dark theme** following the system, accent color picker, and chat wallpaper.
- 🛎️ **System tray**, single-instance, and a background poller with adaptive backoff.

## Setup

Clone the repository:

```bash
git clone https://github.com/tareqWpy/messagebit.git
```

## Build

The only prerequisite is **Python 3.11+**. `build.bat` installs [uv](https://docs.astral.sh/uv/) with `pip`, then uses uv to create the environment and build — no manual dependency steps, and nothing to add to your `PATH`.

One command builds a single portable executable (in PowerShell, prefix with `.\`):

```bat
build.bat
```

That produces `dist\MessageBit.exe` using the version in `version.py`. Optional arguments override the mode and version:

```bat
build.bat onedir 1.8.0
```

Outputs:

```text
onefile  ->  dist\MessageBit.exe
onedir   ->  dist\MessageBit\MessageBit.exe
```

## Run from source

Run against a real modem:

```bat
run.bat
```

Run against the simulated modem, without any device:

```bat
set USE_MOCK=true
run.bat
```

## Data and configuration

All user data lives in `%APPDATA%\MessageBit` (no admin rights required), so swapping the executable keeps your archive:

```text
%APPDATA%\MessageBit\sms.db          messages, contacts, folders
%APPDATA%\MessageBit\config.json     settings and modem password
%APPDATA%\MessageBit\avatars\        per-contact photos
%APPDATA%\MessageBit\background.img   chat wallpaper
```

Settings are read from `config.json` or environment variables (see `.env.example`). Key options: `language`, `poll_mode` (`adaptive`, `fixed`, `manual`), `poll_interval`, `auto_delete`, `keep_on_device`, `use_mock`.

## Security

- Server binds to `127.0.0.1` only; not reachable from the network.
- A random token is generated per run; every `/api` call requires it (CSRF and DNS-rebinding protection).
- Host and Origin headers are validated; non-local requests are rejected.
- Auto-docs (`/docs`, `/openapi.json`) are disabled; message content is never logged.
- Keep the modem on trusted Wi-Fi and never expose it to the internet — its firmware is insecure on the device side, outside this app's control.

## Testing

```bat
python -m uv run pytest tests/
```

109 tests cover the core protocol, storage, and FastAPI layers.

## License

Released under the MIT License — free to use, provided the copyright and license notice are retained. See [LICENSE](LICENSE).

## Bugs or Opinions

Feel free to open an issue if you hit a bug or have a request for this repo! 😊
