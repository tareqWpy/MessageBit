import os
import sys
import time

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from core.mock import MockModem
from core.protocol import ModemOffline
from service.poller import Poller
from service.store import Store
from tests.test_server import AUTH, client  # noqa: F401


class CountingModem(MockModem):
    fetches = 0

    def fetch_received(self, *args, **kwargs):
        self.fetches += 1
        return super().fetch_received(*args, **kwargs)


def _wait_for(check, timeout=3):
    end = time.time() + timeout
    while time.time() < end:
        if check():
            return True
        time.sleep(0.01)
    return False


@pytest.fixture
def poller(tmp_path):
    poller = Poller(CountingModem(), Store(str(tmp_path / "t.db")), auto_delete=False)
    yield poller
    poller.stop()
    if poller._thread:
        poller._thread.join(3)


def test_fixed_interval_ignores_focus_and_backoff(poller):
    poller.configure("fixed", 30)
    poller._empty_streak = 5
    assert poller.current_interval() == 30
    poller.presence.update(focused=True)
    assert poller.current_interval() == 30


def test_manual_mode_only_checks_on_refresh(poller):
    poller.configure("manual", 1)
    poller.start()
    time.sleep(0.2)
    assert poller.modem.fetches == 0
    assert poller.refresh()["new"] == 3
    assert poller.modem.fetches == 1


def test_mode_change_takes_effect_immediately(poller):
    poller.configure("manual", 60)
    poller.start()
    time.sleep(0.05)
    poller.configure("fixed", 60)
    assert _wait_for(lambda: poller.modem.fetches == 1)
    poller.configure("fixed", 1)
    assert _wait_for(lambda: poller.modem.fetches >= 3)


def test_refresh_endpoint(client):  # noqa: F811
    assert client.post("/api/refresh", headers=AUTH).json() == {
        "ok": True, "online": True, "error": "", "new": 3}
    client.store.set_blocked("+989120000000", True)
    client.modem.inject("+989120000000", "spam")
    client.modem.inject("+989121111111", "hi")
    assert client.post("/api/refresh", headers=AUTH).json()["new"] == 1

    def offline():
        raise ModemOffline("down")

    client.modem.fetch_received = offline
    body = client.post("/api/refresh", headers=AUTH).json()
    assert body == {"ok": False, "online": False, "error": "down", "new": 0}


def test_poll_mode_setting(client):  # noqa: F811
    r = client.post("/api/settings", json={"poll_mode": "fixed", "poll_interval": 1}, headers=AUTH)
    assert r.json()["ok"]
    assert (client.poller.mode, client.poller.current_interval()) == ("fixed", 1)
    status = client.get("/api/status", headers=AUTH).json()
    assert (status["poll_mode"], status["poll_interval"]) == ("fixed", 1)
    r = client.post("/api/settings", json={"poll_mode": "nope"}, headers=AUTH)
    assert r.status_code == 400
    assert client.poller.mode == "fixed"
