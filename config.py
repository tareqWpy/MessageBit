import hashlib
import json
import os

from version import APP_NAME


def data_dir():
    base = os.environ.get("APPDATA") or os.path.expanduser("~")
    path = os.path.join(base, APP_NAME)
    legacy = os.path.join(base, "mifi-sms")
    if not os.path.exists(path) and os.path.isdir(legacy):
        try:
            os.rename(legacy, path)
        except OSError:
            path = legacy
    os.makedirs(path, exist_ok=True)
    return path


def _config_path():
    return os.path.join(data_dir(), "config.json")


DEFAULTS = {
    "language": "fa",
    "modem_ip": "192.168.1.1",
    "modem_user": "admin",
    "modem_pass": "admin",
    "poll_mode": "adaptive",
    "poll_interval": 15,
    "active_poll_interval": 5,
    "max_poll_interval": 60,
    "maintenance_interval": 30,
    "notify_sound": True,
    "notify_custom": True,
    "notify_duration": 6,
    "notify_position": "top-right",
    "auto_delete": True,
    "keep_on_device": 10,
    "drain_outbox": True,
    "keep_sent_on_device": 15,
    "idle_notify_seconds": 30,
    "tz_offset": "+3.5",
    "web_host": "127.0.0.1",
    "web_port": 8730,
    "use_mock": False,
}


def load():
    cfg = dict(DEFAULTS)
    path = _config_path()
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as handle:
                stored = json.load(handle)
            if "idle_notify_seconds" not in stored and "idle_notify_minutes" in stored:
                try:
                    stored["idle_notify_seconds"] = int(stored["idle_notify_minutes"]) * 60
                except (TypeError, ValueError):
                    pass
            stored.pop("idle_notify_minutes", None)
            cfg.update(stored)
        except (ValueError, OSError):
            pass
    for key in DEFAULTS:
        env_key = key.upper()
        if env_key in os.environ:
            raw = os.environ[env_key]
            default = DEFAULTS[key]
            if isinstance(default, bool):
                cfg[key] = raw.strip().lower() in ("1", "true", "yes", "on")
            elif isinstance(default, int):
                try:
                    cfg[key] = int(raw)
                except ValueError:
                    pass
            else:
                cfg[key] = raw
    return cfg


def save(cfg):
    path = _config_path()
    merged = dict(DEFAULTS)
    merged.update(cfg)
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(merged, handle, ensure_ascii=False, indent=2)
    return merged


def db_path():
    return os.path.join(data_dir(), "sms.db")


def log_path():
    return os.path.join(data_dir(), "messagebit.log")


def avatars_dir():
    path = os.path.join(data_dir(), "avatars")
    os.makedirs(path, exist_ok=True)
    return path


def avatar_path(number):
    key = hashlib.sha1((number or "").encode("utf-8")).hexdigest()[:20]
    return os.path.join(avatars_dir(), key + ".png")


def background_path():
    return os.path.join(data_dir(), "background.img")
