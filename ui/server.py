import base64
import logging
import os
import sys
import time
from typing import Optional

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse, FileResponse
from pydantic import BaseModel

import config as appconfig
import i18n
from core.protocol import ModemOffline, ModemError, to_intl
from service.contacts_import import ContactsFileError, parse_contacts
from service.poller import ADAPTIVE, POLL_MODES
from version import APP_NAME, APP_VERSION


log = logging.getLogger("messagebit.server")

STATIC_TYPES = {".js": "application/javascript", ".css": "text/css"}

SETTINGS_READ_KEYS = [
    "language", "modem_ip", "modem_user", "poll_mode", "poll_interval", "auto_delete", "keep_on_device",
    "drain_outbox", "keep_sent_on_device", "idle_notify_seconds", "notify_sound",
    "notify_custom", "notify_duration", "notify_position",
]
SETTINGS_WRITE_KEYS = SETTINGS_READ_KEYS + ["modem_pass"]


def assets_base():
    return getattr(sys, "_MEIPASS", os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


_ASSET_VER = "{}-{}".format(APP_VERSION, int(time.time()))


def _render_template(name, token):
    path = os.path.join(assets_base(), "ui", "templates", name)
    with open(path, "r", encoding="utf-8") as handle:
        html = handle.read()
    return (
        html.replace("__TOKEN__", token)
        .replace("__APP_NAME__", APP_NAME)
        .replace("__VERSION__", APP_VERSION)
        .replace("__ASSETVER__", _ASSET_VER)
    )


def render_index(token):
    return _render_template("index.html", token)


def render_notify(token):
    return _render_template("notify.html", token)


class SendBody(BaseModel):
    number: str
    text: str


class ContactBody(BaseModel):
    number: str
    name: str


class NumberBody(BaseModel):
    number: str = ""


class PinBody(BaseModel):
    number: str = ""
    pinned: bool = False


class MuteBody(BaseModel):
    number: str = ""
    muted: bool = False


class BlockBody(BaseModel):
    number: str = ""
    blocked: bool = False


class MessageIdBody(BaseModel):
    id: str = ""


class IdsBody(BaseModel):
    ids: list = []


class ReorderBody(BaseModel):
    order: list = []


class ActionBody(BaseModel):
    numbers: list = []
    action: str = ""


class FolderCreateBody(BaseModel):
    name: str = ""


class FolderIdBody(BaseModel):
    id: int


class FolderRenameBody(BaseModel):
    id: int
    name: str = ""


class FolderMemberBody(BaseModel):
    id: int
    number: str = ""


class FolderEnableBody(BaseModel):
    id: int
    enabled: bool = False


class ThemeBody(BaseModel):
    theme: Optional[str] = None
    accent: Optional[str] = None


class AvatarBody(BaseModel):
    number: str = ""
    avatar: Optional[dict] = None


class AvatarImageBody(BaseModel):
    number: str = ""
    dataurl: str = ""


class ContactsImportBody(BaseModel):
    dataurl: str = ""
    dry_run: bool = False


class BackgroundBody(BaseModel):
    dataurl: str = ""


def _decode_dataurl(dataurl, limit=12_000_000):
    if not dataurl:
        return None
    if "," in dataurl:
        dataurl = dataurl.split(",", 1)[1]
    try:
        raw = base64.b64decode(dataurl)
    except (ValueError, TypeError):
        return None
    if not raw or len(raw) > limit:
        return None
    return raw


def create_app(ctx):
    app = FastAPI(title=APP_NAME, docs_url=None, redoc_url=None, openapi_url=None)
    store = ctx["store"]
    modem = ctx["modem"]
    poller = ctx["poller"]
    config = ctx["config"]
    token = ctx["token"]
    ui_state = ctx.get("ui_state", {})
    port = config["web_port"]
    allowed_hosts = {"127.0.0.1", "localhost"}
    allowed_origins = {
        "http://127.0.0.1:{}".format(port),
        "http://localhost:{}".format(port),
    }

    @app.middleware("http")
    async def guard(request: Request, call_next):
        host = request.headers.get("host", "").split(":")[0]
        if host not in allowed_hosts:
            return JSONResponse({"error": "forbidden"}, status_code=403)
        origin = request.headers.get("origin")
        if origin and origin not in allowed_origins:
            return JSONResponse({"error": "forbidden"}, status_code=403)
        if request.url.path.startswith("/api"):
            if request.headers.get("x-auth-token") != token:
                return JSONResponse({"error": "unauthorized"}, status_code=401)
        return await call_next(request)

    @app.get("/", response_class=HTMLResponse)
    def index():
        return render_index(token)

    @app.get("/notify", response_class=HTMLResponse)
    def notify_page():
        return render_notify(token)

    @app.get("/static/{name}")
    def static_file(name: str):
        safe = os.path.basename(name)
        ext = os.path.splitext(safe)[1]
        if ext not in STATIC_TYPES:
            return JSONResponse({"error": "not found"}, status_code=404)
        path = os.path.join(assets_base(), "ui", "static", safe)
        if os.path.exists(path):
            return FileResponse(path, media_type=STATIC_TYPES[ext],
                                headers={"Cache-Control": "no-store"})
        return JSONResponse({"error": "not found"}, status_code=404)

    @app.get("/fonts/{name}")
    def fonts(name: str):
        safe = os.path.basename(name)
        path = os.path.join(assets_base(), "assets", "fonts", safe)
        if os.path.exists(path):
            return FileResponse(path, media_type="font/woff2")
        return JSONResponse({"error": "not found"}, status_code=404)

    @app.get("/avatar/{number}")
    def avatar_file(number: str):
        path = appconfig.avatar_path(to_intl(number))
        if os.path.exists(path):
            return FileResponse(path, media_type="image/png",
                                headers={"Cache-Control": "no-store"})
        return JSONResponse({"error": "not found"}, status_code=404)

    @app.get("/background")
    def background_file():
        path = appconfig.background_path()
        if os.path.exists(path):
            return FileResponse(path, headers={"Cache-Control": "no-store"})
        return JSONResponse({"error": "not found"}, status_code=404)

    @app.get("/memoji/{name}")
    def memoji_file(name: str):
        safe = os.path.basename(name)
        if not safe.endswith(".webp"):
            safe = safe + ".webp"
        path = os.path.join(assets_base(), "assets", "memoji", safe)
        if os.path.exists(path):
            return FileResponse(path, media_type="image/webp",
                                headers={"Cache-Control": "max-age=86400"})
        return JSONResponse({"error": "not found"}, status_code=404)

    @app.get("/api/memoji")
    def memoji_list():
        import json
        path = os.path.join(assets_base(), "assets", "memoji", "index.json")
        if os.path.exists(path):
            try:
                with open(path, "r", encoding="utf-8") as handle:
                    return json.load(handle)
            except (ValueError, OSError):
                return []
        return []

    @app.get("/api/status")
    def status():
        state = poller.status() if poller else {"online": None, "last_error": ""}
        probe = ui_state.get("attending_now")
        try:
            is_attending = bool(probe()) if probe else True
        except Exception:
            is_attending = True
        return {
            "online": state["online"],
            "last_error": state["last_error"],
            "unread": store.unread_count(),
            "attending": is_attending,
            "poll_mode": config.get("poll_mode", ADAPTIVE),
            "poll_interval": config.get("poll_interval", 15),
            "tab_counts": store.tab_counts(),
        }

    @app.post("/api/refresh")
    def refresh():
        return poller.refresh()

    @app.post("/api/presence")
    async def presence(request: Request):
        data = await request.json()
        ui_state["focused"] = bool(data.get("focused", True))
        ui_state["active"] = data.get("active")
        ui_state["last_activity"] = float(data.get("last_activity") or time.time())
        ui_state["presence_ts"] = time.time()
        if data.get("focused"):
            ui_state["hidden"] = False
        return {"ok": True}

    @app.get("/api/conversations")
    def conversations(q: str = "", folder: int = None):
        data = store.conversations(q, folder=folder)
        avatars = store.avatars_map()
        for c in data:
            c["avatar"] = avatars.get(c["number"])
        return data

    @app.get("/api/folders")
    def folders_list():
        return store.list_folders()

    @app.post("/api/folder/create")
    def folder_create(body: FolderCreateBody):
        default = i18n.t(config.get("language", "fa"), "folder.default")
        name = (body.name or "").strip() or default
        return {"id": store.create_folder(name)}

    @app.post("/api/folder/rename")
    def folder_rename(body: FolderRenameBody):
        default = i18n.t(config.get("language", "fa"), "folder.default")
        store.rename_folder(body.id, (body.name or "").strip() or default)
        return {"ok": True}

    @app.post("/api/folder/delete")
    def folder_delete(body: FolderIdBody):
        store.delete_folder(body.id)
        return {"ok": True}

    @app.post("/api/folder/add")
    def folder_add(body: FolderMemberBody):
        store.add_to_folder(body.id, str(body.number or ""))
        return {"ok": True}

    @app.post("/api/folder/remove")
    def folder_remove(body: FolderMemberBody):
        store.remove_from_folder(body.id, str(body.number or ""))
        return {"ok": True}

    @app.post("/api/folder/enable")
    def folder_enable(body: FolderEnableBody):
        store.set_folder_enabled(body.id, bool(body.enabled))
        return {"ok": True}

    @app.post("/api/folders/reorder")
    def folders_reorder(body: ReorderBody):
        store.reorder_folders(body.order or [])
        return {"ok": True}

    @app.post("/api/folders/delete")
    def folders_bulk_delete(body: IdsBody):
        store.delete_folders(body.ids or [])
        return {"ok": True}

    @app.get("/api/folders/for")
    def folders_for(number: str = ""):
        return store.folders_for(number)

    @app.get("/api/search")
    def search(q: str = "", after: float = None, before: float = None,
               cursor: float = None, limit: int = 30):
        limit = max(1, min(50, limit))
        res = store.search_messages(q, after=after, before=before, cursor=cursor, limit=limit)
        avatars = store.avatars_map()
        for r in res.get("results", []):
            r["avatar"] = avatars.get(r.get("number"))
        return res

    @app.get("/api/thread")
    def thread(number: str = "", seen: int = 0):
        messages = store.thread(number)
        if seen:
            store.mark_read(number)
        names = store.contacts_map()
        return {"number": number, "name": names.get(number, ""),
                "avatar": store.get_avatar(number), "messages": messages}

    @app.post("/api/conversation/read")
    def conv_read(body: NumberBody):
        store.mark_read(body.number)
        return {"ok": True}

    @app.post("/api/messages/read")
    def messages_read(body: IdsBody):
        store.mark_read_ids(body.ids or [])
        return {"ok": True, "unread": store.unread_count()}

    @app.post("/api/message/delete")
    def message_delete(body: MessageIdBody):
        if not body.id:
            return JSONResponse({"ok": False, "error": "empty"}, status_code=400)
        store.delete_message(body.id)
        return {"ok": True}

    @app.post("/api/send")
    def send(body: SendBody):
        number = to_intl(body.number.strip())
        text = body.text
        if not number or not text:
            return JSONResponse({"ok": False, "error": "empty"}, status_code=400)
        try:
            ok, _response = modem.send(number, text, config.get("tz_offset", "+3.5"))
        except (ModemOffline, ModemError) as error:
            return JSONResponse({"ok": False, "error": str(error)}, status_code=502)
        if not ok:
            return JSONResponse({"ok": False, "error": "device_rejected"}, status_code=502)
        store.add_sent(number, text, status="sent")
        return {"ok": True}

    @app.post("/api/contact")
    def contact(body: ContactBody):
        number = to_intl(body.number.strip())
        name = body.name.strip()
        if not number:
            return JSONResponse({"ok": False, "error": "empty"}, status_code=400)
        store.add_contact(number, name)
        return {"ok": True, "number": number}

    @app.post("/api/conversation/pin")
    def conv_pin(body: PinBody):
        store.set_pinned(body.number, bool(body.pinned))
        return {"ok": True}

    @app.post("/api/conversation/mute")
    def conv_mute(body: MuteBody):
        store.set_muted(body.number, bool(body.muted))
        return {"ok": True}

    @app.post("/api/conversation/block")
    def conv_block(body: BlockBody):
        store.set_blocked(body.number, bool(body.blocked))
        return {"ok": True}

    @app.post("/api/conversations/reorder")
    def conv_reorder(body: ReorderBody):
        store.reorder_pins([str(n) for n in (body.order or [])])
        return {"ok": True}

    @app.post("/api/conversation/delete")
    def conv_delete(body: NumberBody):
        store.delete_conversation(body.number)
        return {"ok": True}

    @app.post("/api/conversations/action")
    def conv_action(body: ActionBody):
        numbers = [str(n) for n in (body.numbers or []) if n]
        action = body.action
        for number in numbers:
            if action == "delete":
                store.delete_conversation(number)
            elif action == "block":
                store.set_blocked(number, True)
            elif action == "unblock":
                store.set_blocked(number, False)
            elif action == "mute":
                store.set_muted(number, True)
            elif action == "unmute":
                store.set_muted(number, False)
        return {"ok": True, "count": len(numbers)}

    @app.post("/api/messages/delete")
    def messages_delete(body: IdsBody):
        ids = [str(i) for i in (body.ids or []) if i]
        store.delete_messages(ids)
        return {"ok": True, "count": len(ids)}

    @app.get("/api/contacts")
    def contacts_list():
        data = store.list_contacts()
        avatars = store.avatars_map()
        for c in data:
            c["avatar"] = avatars.get(c["number"])
        return data

    @app.post("/api/contacts/import")
    def contacts_import(body: ContactsImportBody):
        raw = _decode_dataurl(body.dataurl, limit=50_000_000)
        if raw is None:
            return JSONResponse({"ok": False, "error": "bad_file"}, status_code=400)
        try:
            contacts, skipped = parse_contacts(raw)
        except ContactsFileError as error:
            return JSONResponse({"ok": False, "error": str(error)}, status_code=400)
        result = store.import_contacts(contacts, dry_run=body.dry_run)
        return {"ok": True, "skipped": skipped, **result}

    @app.post("/api/contact/avatar")
    def contact_avatar(body: AvatarBody):
        number = to_intl(body.number.strip())
        if not number:
            return JSONResponse({"ok": False, "error": "empty"}, status_code=400)
        store.set_avatar(number, body.avatar)
        return {"ok": True}

    @app.post("/api/contact/avatar/image")
    def contact_avatar_image(body: AvatarImageBody):
        number = to_intl(body.number.strip())
        if not number:
            return JSONResponse({"ok": False, "error": "empty"}, status_code=400)
        raw = _decode_dataurl(body.dataurl)
        if raw is None:
            return JSONResponse({"ok": False, "error": "bad_image"}, status_code=400)
        with open(appconfig.avatar_path(number), "wb") as handle:
            handle.write(raw)
        avatar = store.get_avatar(number) or {}
        fg = dict(avatar.get("fg") or {})
        fg["type"] = "image"
        avatar["fg"] = fg
        avatar["img_v"] = int(time.time())
        store.set_avatar(number, avatar)
        return {"ok": True, "avatar": avatar}

    @app.post("/api/contact/avatar/remove_image")
    def contact_avatar_remove_image(body: NumberBody):
        number = to_intl(body.number.strip())
        path = appconfig.avatar_path(number)
        if os.path.exists(path):
            try:
                os.remove(path)
            except OSError:
                pass
        avatar = store.get_avatar(number)
        if avatar and (avatar.get("fg") or {}).get("type") == "image":
            avatar["fg"] = {"type": "initial"}
            store.set_avatar(number, avatar)
        return {"ok": True, "avatar": avatar}

    @app.post("/api/background")
    def set_background(body: BackgroundBody):
        raw = _decode_dataurl(body.dataurl)
        if raw is None:
            return JSONResponse({"ok": False, "error": "bad_image"}, status_code=400)
        with open(appconfig.background_path(), "wb") as handle:
            handle.write(raw)
        return {"ok": True}

    @app.post("/api/background/clear")
    def clear_background():
        path = appconfig.background_path()
        if os.path.exists(path):
            try:
                os.remove(path)
            except OSError:
                pass
        return {"ok": True}

    @app.post("/api/contact/delete")
    def contact_delete(body: ContactBody):
        number = body.number.strip()
        if not number:
            return JSONResponse({"ok": False, "error": "empty"}, status_code=400)
        store.delete_contact(number)
        return {"ok": True}

    @app.get("/api/settings")
    def get_settings():
        data = {key: config.get(key) for key in SETTINGS_READ_KEYS}
        data["background"] = os.path.exists(appconfig.background_path())
        return data

    @app.post("/api/settings")
    async def set_settings(request: Request):
        incoming = await request.json()
        if incoming.get("poll_mode", ADAPTIVE) not in POLL_MODES:
            return JSONResponse({"ok": False, "error": "bad_poll_mode"}, status_code=400)
        merged = dict(config)
        for key in SETTINGS_WRITE_KEYS:
            if key in incoming and incoming[key] != "":
                merged[key] = incoming[key]
        saved = appconfig.save(merged)
        config.update(saved)
        if "language" in incoming:
            apply_lang = ui_state.get("apply_language")
            if apply_lang:
                try:
                    apply_lang(config.get("language", "fa"))
                except Exception:
                    log.warning("apply_language failed", exc_info=True)
        if poller:
            poller.configure(config.get("poll_mode"), int(config["poll_interval"]))
            poller.auto_delete = bool(config["auto_delete"])
            poller.keep_on_device = int(config["keep_on_device"])
            poller.drain_outbox = bool(config["drain_outbox"])
            poller.keep_sent_on_device = int(config["keep_sent_on_device"])
        return {"ok": True, "restart_required": "modem_ip" in incoming or "modem_pass" in incoming}

    @app.post("/api/theme")
    def set_theme(body: ThemeBody):
        theme = "light" if str(body.theme) == "light" else "dark"
        ui_state["theme"] = theme
        accent = body.accent
        if isinstance(accent, str) and accent.startswith("#") and len(accent) in (4, 7):
            ui_state["accent"] = accent
        apply = ui_state.get("apply_theme")
        if apply:
            try:
                apply(theme)
            except Exception:
                log.warning("apply_theme failed", exc_info=True)
        return {"ok": True}

    return app
