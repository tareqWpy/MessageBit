import logging
import threading
import time

from core.protocol import ModemOffline, ModemError


log = logging.getLogger("messagebit.poller")

ADAPTIVE = "adaptive"  # faster while the app is in use, backs off while it is idle
FIXED = "fixed"        # exactly every `interval` seconds
MANUAL = "manual"      # only when refresh() is called
POLL_MODES = (ADAPTIVE, FIXED, MANUAL)


class Poller:
    def __init__(self, modem, store, interval=15, auto_delete=True, keep_on_device=20,
                 drain_outbox=True, keep_sent_on_device=15, on_new=None,
                 presence=None, active_interval=7, max_interval=60, maintenance_interval=30,
                 mode=ADAPTIVE):
        self.modem = modem
        self.store = store
        self.interval = interval
        self.mode = mode if mode in POLL_MODES else ADAPTIVE
        self.active_interval = active_interval
        self.max_interval = max_interval
        self.maintenance_interval = maintenance_interval
        self.auto_delete = auto_delete
        self.keep_on_device = keep_on_device
        self.drain_outbox = drain_outbox
        self.keep_sent_on_device = keep_sent_on_device
        self.on_new = on_new
        self.presence = presence if presence is not None else {}
        self._stop = threading.Event()
        self._wake = threading.Event()
        self._tick_lock = threading.Lock()
        self._last_new = 0
        self._thread = None
        self._primed = False
        self._empty_streak = 0
        self._last_maint = 0.0
        self.online = False
        self.last_error = ""

    def _active(self):
        return bool(self.presence.get("focused")) and not self.presence.get("hidden")

    def current_interval(self):
        """Seconds until the next automatic check, or None to wait for refresh()."""
        if self.mode == MANUAL:
            return None
        if self.mode == FIXED:
            return max(1, self.interval)
        if self._active():
            return max(1, min(self.interval, self.active_interval))
        factor = 2 ** min(self._empty_streak, 5)
        return max(1, min(self.max_interval, self.interval * factor))

    def start(self):
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()

    def stop(self):
        self._stop.set()
        self._wake.set()

    def configure(self, mode, interval):
        mode = mode if mode in POLL_MODES else ADAPTIVE
        if (mode, interval) == (self.mode, self.interval):
            return
        self.mode = mode
        self.interval = interval
        self._empty_streak = 0
        self._wake.set()

    def refresh(self):
        """Check the modem right now, whatever the mode is."""
        with self._tick_lock:
            self._tick()
            return {"ok": not self.last_error, "online": self.online,
                    "error": self.last_error, "new": self._last_new}

    def _run(self):
        log.info("poller started")
        while not self._stop.is_set():
            if self.mode != MANUAL:
                try:
                    self.refresh()
                except Exception:
                    log.exception("poll tick crashed (recovered)")
            self._wake.wait(self.current_interval())
            self._wake.clear()

    def _tick(self):
        self._last_new = 0
        try:
            messages = self.modem.fetch_received()
            self.online = True
            self.last_error = ""
        except ModemOffline as error:
            self.online = False
            self.last_error = str(error)
            log.warning("modem offline: %s", error)
            return
        except ModemError as error:
            self.online = False
            self.last_error = str(error)
            log.error("modem error: %s", error)
            return
        except Exception as error:
            self.last_error = str(error)
            log.exception("unexpected poll error")
            return

        new_messages = []
        for message in messages:
            if self.store.add_received(message):
                new_messages.append(message)

        if new_messages:
            self._last_new = sum(not self.store.is_blocked(m.get("number", "")) for m in new_messages)
            log.info("stored %d new message(s)", len(new_messages))
            if self.on_new and self._primed:
                try:
                    self.on_new(new_messages)
                except Exception:
                    log.exception("on_new callback failed")
        self._primed = True

        if new_messages or self._active():
            self._empty_streak = 0
        else:
            self._empty_streak = min(self._empty_streak + 1, 8)

        now = time.monotonic()
        near_cap = len(messages) >= max(self.keep_on_device + 1, 90)
        if near_cap or (now - self._last_maint) >= self.maintenance_interval:
            self._last_maint = now
            if self.auto_delete:
                self._drain_inbox(messages)
            self._sync_outbox()

    def _drain_inbox(self, messages):
        archived = [m for m in messages if m.get("id")]
        archived.sort(key=lambda m: m.get("ts_epoch") or 0)
        if len(archived) > self.keep_on_device:
            to_delete = [m["id"] for m in archived[: len(archived) - self.keep_on_device]]
            try:
                self.modem.delete(to_delete)
                log.info("drained %d oldest message(s) from device", len(to_delete))
            except (ModemOffline, ModemError) as error:
                log.warning("drain failed: %s", error)

    def _sync_outbox(self):
        try:
            sent_items = self.modem.fetch_sent()
        except (ModemOffline, ModemError) as error:
            log.warning("sent fetch failed: %s", error)
            return
        delete_ids = []
        for item in sent_items:
            key = self.store.match_outbox(item["number"], item["content"])
            if key:
                self.store.set_status(key, item["status"])
                if self.drain_outbox and item["id"]:
                    delete_ids.append(item["id"])
        if self.drain_outbox and len(sent_items) > self.keep_sent_on_device:
            for item in sent_items[self.keep_sent_on_device:]:
                if item["id"]:
                    delete_ids.append(item["id"])
        delete_ids = list(dict.fromkeys(delete_ids))
        if delete_ids:
            try:
                self.modem.delete(delete_ids, mem_store="1")
                log.info("removed %d message(s) from outbox", len(delete_ids))
            except (ModemOffline, ModemError) as error:
                log.warning("outbox delete failed: %s", error)

    def status(self):
        return {"online": self.online, "last_error": self.last_error}
