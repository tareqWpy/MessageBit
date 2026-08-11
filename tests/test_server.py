import os
import sys
import tempfile

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi.testclient import TestClient

from core.mock import MockModem
from service.store import Store
from service.poller import Poller
from ui.server import create_app

TOKEN = "TESTTOKEN"
PORT = 8730
AUTH = {"X-Auth-Token": TOKEN}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("APPDATA", str(tmp_path))
    store = Store(str(tmp_path / "sms.db"))
    modem = MockModem()
    poller = Poller(modem, store, auto_delete=False, drain_outbox=False)
    config = {
        "web_port": PORT,
        "poll_interval": 15,
        "tz_offset": "+3.5",
        "modem_ip": "192.168.1.1",
        "modem_user": "admin",
        "auto_delete": False,
        "keep_on_device": 10,
        "drain_outbox": False,
        "keep_sent_on_device": 15,
    }
    ctx = {
        "store": store,
        "modem": modem,
        "poller": poller,
        "config": config,
        "token": TOKEN,
        "ui_state": {},
    }
    app = create_app(ctx)
    tc = TestClient(app, base_url="http://127.0.0.1:{}".format(PORT))
    tc.store = store
    tc.modem = modem
    tc.poller = poller
    return tc


def test_api_requires_token(client):
    assert client.get("/api/status").status_code == 401
    assert client.get("/api/status", headers=AUTH).status_code == 200


def test_rejects_foreign_host(client):
    r = client.get("/api/status", headers={**AUTH, "Host": "evil.example"})
    assert r.status_code == 403


def test_rejects_foreign_origin(client):
    r = client.get("/api/status", headers={**AUTH, "Origin": "http://evil.example"})
    assert r.status_code == 403


def test_status_shape(client):
    body = client.get("/api/status", headers=AUTH).json()
    assert set(body) >= {"online", "last_error", "unread", "attending", "poll_interval"}


def test_conversations_and_thread(client):
    client.store.add_received({"id": "LRCV1", "number": "0912", "content": "سلام",
                               "ts": "1405/05/17 10:00", "ts_epoch": 1700000000})
    convs = client.get("/api/conversations", headers=AUTH).json()
    assert [c["number"] for c in convs] == ["0912"]
    assert convs[0]["unread"] == 1
    thread = client.get("/api/thread", params={"number": "0912"}, headers=AUTH).json()
    assert thread["number"] == "0912"
    assert [m["content"] for m in thread["messages"]] == ["سلام"]


def test_thread_seen_marks_read(client):
    client.store.add_received({"id": "LRCV1", "number": "0912", "content": "x",
                               "ts": "1405/05/17 10:00", "ts_epoch": 1700000000})
    client.get("/api/thread", params={"number": "0912", "seen": 1}, headers=AUTH)
    assert client.store.unread_count() == 0


def test_send_persists_outbound(client):
    r = client.post("/api/send", json={"number": "09121234567", "text": "درود"}, headers=AUTH)
    assert r.json() == {"ok": True}
    assert client.modem.sent[0]["text"] == "درود"
    out = [m for m in client.store.list_messages() if m["direction"] == "out"]
    assert out and out[0]["content"] == "درود"


def test_send_rejects_empty(client):
    r = client.post("/api/send", json={"number": "", "text": ""}, headers=AUTH)
    assert r.status_code == 400


def test_contact_normalizes_number(client):
    r = client.post("/api/contact", json={"number": "09383451445", "name": "علی"}, headers=AUTH)
    assert r.json()["number"] == "+989383451445"
    assert client.store.contacts_map()["+989383451445"] == "علی"


def test_messages_read_endpoint(client):
    client.store.add_received({"id": "LRCV1", "number": "0912", "content": "a",
                               "ts": "t", "ts_epoch": 1700000000})
    client.store.add_received({"id": "LRCV2", "number": "0912", "content": "b",
                               "ts": "t", "ts_epoch": 1700000060})
    ids = [m["id"] for m in client.store.thread("0912")]
    r = client.post("/api/messages/read", json={"ids": [ids[0]]}, headers=AUTH)
    assert r.json()["unread"] == 1


def test_presence_updates_state(client):
    client.post("/api/presence",
                json={"focused": True, "active": "0912", "last_activity": 1700000000},
                headers=AUTH)
    r = client.get("/api/status", headers=AUTH)
    assert r.status_code == 200


def test_folder_lifecycle(client):
    fid = client.post("/api/folder/create", json={"name": "کار"}, headers=AUTH).json()["id"]
    client.post("/api/folder/add", json={"id": fid, "number": "0912"}, headers=AUTH)
    assert client.get("/api/folders/for", params={"number": "0912"}, headers=AUTH).json() == [fid]
    folders = client.get("/api/folders", headers=AUTH).json()
    assert folders[0]["name"] == "کار" and folders[0]["count"] == 1
    client.post("/api/folder/rename", json={"id": fid, "name": "خانواده"}, headers=AUTH)
    assert client.get("/api/folders", headers=AUTH).json()[0]["name"] == "خانواده"
    client.post("/api/folder/remove", json={"id": fid, "number": "0912"}, headers=AUTH)
    assert client.get("/api/folders/for", params={"number": "0912"}, headers=AUTH).json() == []
    client.post("/api/folder/delete", json={"id": fid}, headers=AUTH)
    assert client.get("/api/folders", headers=AUTH).json() == []


def test_conversation_actions_bulk(client):
    for i, num in enumerate(["0911", "0912"]):
        client.store.add_received({"id": "L{}".format(i), "number": num, "content": "x",
                                   "ts": "t", "ts_epoch": 1700000000 + i})
    r = client.post("/api/conversations/action",
                    json={"numbers": ["0911", "0912"], "action": "block"}, headers=AUTH)
    assert r.json()["count"] == 2
    assert client.store.is_blocked("0911") and client.store.is_blocked("0912")


def test_settings_get_and_update(client):
    body = client.get("/api/settings", headers=AUTH).json()
    assert "poll_interval" in body
    client.post("/api/settings", json={"poll_interval": 42}, headers=AUTH)
    assert client.poller.interval == 42


def test_theme_endpoint_records_state(client):
    r = client.post("/api/theme", json={"theme": "light", "accent": "#3b82f6"}, headers=AUTH)
    assert r.json() == {"ok": True}


def test_malformed_body_is_rejected(client):
    # missing required "id" -> pydantic validation error, not a 500
    r = client.post("/api/folder/delete", json={}, headers=AUTH)
    assert r.status_code == 422


def test_message_delete_empty_id_returns_400(client):
    r = client.post("/api/message/delete", json={"id": ""}, headers=AUTH)
    assert r.status_code == 400
