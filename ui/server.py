import logging
import os
import sys
import time

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse, FileResponse
from pydantic import BaseModel

from core.protocol import ModemOffline, ModemError, to_intl
from version import APP_NAME, APP_VERSION


log = logging.getLogger("messagebit.server")

STATIC_TYPES = {".js": "application/javascript", ".css": "text/css"}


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
            "poll_interval": config.get("poll_interval", 15),
        }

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
        return store.conversations(q, folder=folder)

    @app.get("/api/folders")
    def folders_list():
        return store.list_folders()

    @app.post("/api/folder/create")
    async def folder_create(request: Request):
        data = await request.json()
        name = (data.get("name") or "").strip() or "پوشه"
        return {"id": store.create_folder(name)}

    @app.post("/api/folder/rename")
    async def folder_rename(request: Request):
        data = await request.json()
        store.rename_folder(int(data.get("id")), (data.get("name") or "").strip() or "پوشه")
        return {"ok": True}

    @app.post("/api/folder/delete")
    async def folder_delete(request: Request):
        data = await request.json()
        store.delete_folder(int(data.get("id")))
        return {"ok": True}

    @app.post("/api/folder/add")
    async def folder_add(request: Request):
        data = await request.json()
        store.add_to_folder(int(data.get("id")), str(data.get("number", "")))
        return {"ok": True}

    @app.post("/api/folder/remove")
    async def folder_remove(request: Request):
        data = await request.json()
        store.remove_from_folder(int(data.get("id")), str(data.get("number", "")))
        return {"ok": True}

    @app.post("/api/folder/enable")
    async def folder_enable(request: Request):
        data = await request.json()
        store.set_folder_enabled(int(data.get("id")), bool(data.get("enabled")))
        return {"ok": True}

    @app.post("/api/folders/reorder")
    async def folders_reorder(request: Request):
        data = await request.json()
        store.reorder_folders(data.get("order") or [])
        return {"ok": True}

    @app.post("/api/folders/delete")
    async def folders_bulk_delete(request: Request):
        data = await request.json()
        store.delete_folders(data.get("ids") or [])
        return {"ok": True}

    @app.get("/api/folders/for")
    def folders_for(number: str = ""):
        return store.folders_for(number)

    @app.get("/api/search")
    def search(q: str = "", after: float = None, before: float = None,
               cursor: float = None, limit: int = 30):
        limit = max(1, min(50, limit))
        return store.search_messages(q, after=after, before=before, cursor=cursor, limit=limit)

    @app.get("/api/thread")
    def thread(number: str = "", seen: int = 0):
        messages = store.thread(number)
        if seen:
            store.mark_read(number)
        names = store.contacts_map()
        return {"number": number, "name": names.get(number, ""), "messages": messages}

    @app.post("/api/conversation/read")
    async def conv_read(request: Request):
        data = await request.json()
        store.mark_read(data.get("number", ""))
        return {"ok": True}

    @app.post("/api/messages/read")
    async def messages_read(request: Request):
        data = await request.json()
        store.mark_read_ids(data.get("ids") or [])
        return {"ok": True, "unread": store.unread_count()}

    @app.post("/api/message/delete")
    async def message_delete(request: Request):
        data = await request.json()
        key = data.get("id", "")
        if not key:
            return JSONResponse({"ok": False, "error": "empty"}, status_code=400)
        store.delete_message(key)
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
    async def conv_pin(request: Request):
        data = await request.json()
        store.set_pinned(data.get("number", ""), bool(data.get("pinned")))
        return {"ok": True}

    @app.post("/api/conversation/mute")
    async def conv_mute(request: Request):
        data = await request.json()
        store.set_muted(data.get("number", ""), bool(data.get("muted")))
        return {"ok": True}

    @app.post("/api/conversation/block")
    async def conv_block(request: Request):
        data = await request.json()
        store.set_blocked(data.get("number", ""), bool(data.get("blocked")))
        return {"ok": True}

    @app.post("/api/conversations/reorder")
    async def conv_reorder(request: Request):
        data = await request.json()
        numbers = data.get("order") or []
        store.reorder_pins([str(n) for n in numbers])
        return {"ok": True}

    @app.post("/api/conversation/delete")
    async def conv_delete(request: Request):
        data = await request.json()
        store.delete_conversation(data.get("number", ""))
        return {"ok": True}

    @app.post("/api/conversations/action")
    async def conv_action(request: Request):
        data = await request.json()
        numbers = [str(n) for n in (data.get("numbers") or []) if n]
        action = data.get("action", "")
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
    async def messages_delete(request: Request):
        data = await request.json()
        ids = [str(i) for i in (data.get("ids") or []) if i]
        store.delete_messages(ids)
        return {"ok": True, "count": len(ids)}

    @app.get("/api/contacts")
    def contacts_list():
        return store.list_contacts()

    @app.post("/api/contact/delete")
    def contact_delete(body: ContactBody):
        number = body.number.strip()
        if not number:
            return JSONResponse({"ok": False, "error": "empty"}, status_code=400)
        store.delete_contact(number)
        return {"ok": True}

    @app.get("/api/settings")
    def get_settings():
        keys = ["modem_ip", "modem_user", "poll_interval", "auto_delete", "keep_on_device", "drain_outbox", "keep_sent_on_device", "idle_notify_seconds", "notify_sound", "notify_custom", "notify_duration", "notify_position"]
        return {key: config.get(key) for key in keys}

    @app.post("/api/settings")
    async def set_settings(request: Request):
        import config as appconfig

        incoming = await request.json()
        merged = dict(config)
        for key in ["modem_ip", "modem_user", "modem_pass", "poll_interval", "auto_delete", "keep_on_device", "drain_outbox", "keep_sent_on_device", "idle_notify_seconds", "notify_sound", "notify_custom", "notify_duration", "notify_position"]:
            if key in incoming and incoming[key] != "":
                merged[key] = incoming[key]
        saved = appconfig.save(merged)
        config.update(saved)
        if poller:
            poller.interval = int(config["poll_interval"])
            poller.auto_delete = bool(config["auto_delete"])
            poller.keep_on_device = int(config["keep_on_device"])
            poller.drain_outbox = bool(config["drain_outbox"])
            poller.keep_sent_on_device = int(config["keep_sent_on_device"])
        return {"ok": True, "restart_required": "modem_ip" in incoming or "modem_pass" in incoming}

    @app.post("/api/theme")
    async def set_theme(request: Request):
        data = await request.json()
        theme = "light" if str(data.get("theme")) == "light" else "dark"
        ui_state["theme"] = theme
        accent = data.get("accent")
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
