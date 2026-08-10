import datetime
import hashlib
import sqlite3
import threading
import time

from core.protocol import format_jalali, number_tail, display_ts


SCHEMA = """
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  direction TEXT,
  number TEXT,
  content TEXT,
  ts TEXT,
  created_at REAL,
  read INTEGER DEFAULT 0,
  status TEXT DEFAULT '',
  deleted INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS contacts (
  number TEXT PRIMARY KEY,
  name TEXT
);
CREATE TABLE IF NOT EXISTS convmeta (
  number TEXT PRIMARY KEY,
  pinned INTEGER DEFAULT 0,
  muted INTEGER DEFAULT 0,
  blocked INTEGER DEFAULT 0,
  sort_order INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_messages_number ON messages(number);
CREATE INDEX IF NOT EXISTS idx_messages_created ON messages(created_at);
"""


class Store:
    def __init__(self, path):
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.executescript(SCHEMA)
        self._migrate()
        self.conn.commit()
        self.lock = threading.Lock()

    def _migrate(self):
        cols = [r["name"] for r in self.conn.execute("PRAGMA table_info(messages)").fetchall()]
        if "status" not in cols:
            self.conn.execute("ALTER TABLE messages ADD COLUMN status TEXT DEFAULT ''")
        if "deleted" not in cols:
            self.conn.execute("ALTER TABLE messages ADD COLUMN deleted INTEGER DEFAULT 0")
        metacols = [r["name"] for r in self.conn.execute("PRAGMA table_info(convmeta)").fetchall()]
        if "blocked" not in metacols:
            self.conn.execute("ALTER TABLE convmeta ADD COLUMN blocked INTEGER DEFAULT 0")
        if "sort_order" not in metacols:
            self.conn.execute("ALTER TABLE convmeta ADD COLUMN sort_order INTEGER DEFAULT 0")
        self._rekey_received()

    def _rekey_received(self):
        rows = self.conn.execute(
            "SELECT id, number, content, ts FROM messages WHERE direction='in'"
        ).fetchall()
        for row in rows:
            old = row["id"]
            if old.startswith("in:h:"):
                continue
            device_index = old[3:] if old.startswith("in:") else old
            new_id = self._key({
                "id": device_index,
                "number": row["number"],
                "content": row["content"],
                "ts": row["ts"],
            })
            if new_id == old:
                continue
            try:
                self.conn.execute("UPDATE messages SET id=? WHERE id=?", (new_id, old))
            except sqlite3.IntegrityError:
                self.conn.execute("DELETE FROM messages WHERE id=?", (old,))

    def _key(self, message):
        basis = "{}|{}|{}|{}".format(
            message.get("id", ""),
            message.get("number", ""),
            message.get("content", ""),
            message.get("ts", ""),
        ).encode("utf-8")
        return "in:h:" + hashlib.sha1(basis).hexdigest()

    def add_received(self, message):
        key = self._key(message)
        with self.lock:
            exists = self.conn.execute("SELECT 1 FROM messages WHERE id=?", (key,)).fetchone()
            if exists:
                return False
            created = message.get("ts_epoch") or time.time()
            self.conn.execute(
                "INSERT INTO messages (id, direction, number, content, ts, created_at, read) "
                "VALUES (?,?,?,?,?,?,0)",
                (
                    key,
                    "in",
                    message.get("number", ""),
                    message.get("content", ""),
                    message.get("ts", ""),
                    created,
                ),
            )
            self.conn.commit()
            return True

    def add_sent(self, number, content, status="sent"):
        now = time.time()
        key = "out:" + hashlib.sha1((number + content + str(now)).encode("utf-8")).hexdigest()
        ts = format_jalali(datetime.datetime.fromtimestamp(now))
        with self.lock:
            self.conn.execute(
                "INSERT INTO messages (id, direction, number, content, ts, created_at, read, status) "
                "VALUES (?,?,?,?,?,?,1,?)",
                (key, "out", number, content, ts, now, status),
            )
            self.conn.commit()
        return key

    def pending_outbox(self):
        rows = self.conn.execute(
            "SELECT id, number, content, status FROM messages "
            "WHERE direction='out' AND status IN ('sent','pending') ORDER BY created_at ASC"
        ).fetchall()
        return [dict(row) for row in rows]

    def set_status(self, key, status):
        with self.lock:
            self.conn.execute("UPDATE messages SET status=? WHERE id=?", (status, key))
            self.conn.commit()

    def match_outbox(self, number, content):
        tail = number_tail(number)
        rows = self.conn.execute(
            "SELECT id, number FROM messages "
            "WHERE direction='out' AND content=? AND status IN ('sent','pending') ORDER BY created_at ASC"
        , (content,)).fetchall()
        for row in rows:
            if number_tail(row["number"]) == tail:
                return row["id"]
        return rows[0]["id"] if rows else None

    def delete_message(self, key):
        with self.lock:
            self.conn.execute("UPDATE messages SET deleted=1 WHERE id=?", (key,))
            self.conn.commit()

    def delete_messages(self, keys):
        keys = [k for k in keys if k]
        if not keys:
            return
        with self.lock:
            self.conn.executemany("UPDATE messages SET deleted=1 WHERE id=?", [(k,) for k in keys])
            self.conn.commit()

    def thread(self, number):
        rows = self.conn.execute(
            "SELECT * FROM messages WHERE number=? AND deleted=0 ORDER BY created_at ASC", (number,)
        ).fetchall()
        result = []
        for row in rows:
            item = dict(row)
            item["ts"] = display_ts(item.get("ts"), item.get("created_at"))
            result.append(item)
        return result

    def conversations(self, query=""):
        names = self.contacts_map()
        rows = self.conn.execute(
            "SELECT * FROM messages WHERE deleted=0 ORDER BY created_at DESC"
        ).fetchall()
        content_nums = set()
        if query:
            like = "%" + query + "%"
            content_nums = {
                r["number"]
                for r in self.conn.execute(
                    "SELECT DISTINCT number FROM messages WHERE deleted=0 AND content LIKE ?",
                    (like,),
                ).fetchall()
            }
        meta = self._meta_map()
        seen = {}
        order = []
        for row in rows:
            number = row["number"]
            if number not in seen:
                m = meta.get(number, {"pinned": 0, "muted": 0, "blocked": 0, "sort_order": 0})
                seen[number] = {
                    "number": number,
                    "name": names.get(number, ""),
                    "last": row["content"],
                    "last_direction": row["direction"],
                    "last_status": row["status"],
                    "ts": display_ts(row["ts"], row["created_at"]),
                    "created_at": row["created_at"],
                    "unread": 0,
                    "pinned": m["pinned"],
                    "muted": m["muted"],
                    "blocked": m["blocked"],
                    "sort_order": m["sort_order"],
                }
                order.append(number)
            if row["direction"] == "in" and not row["read"]:
                seen[number]["unread"] += 1
        items = [seen[n] for n in order]
        if query:
            q = query.strip().lower()
            items = [
                c
                for c in items
                if q in (c["name"] or "").lower()
                or q in (c["number"] or "").lower()
                or c["number"] in content_nums
            ]
        pinned = [c for c in items if c["pinned"] and not c["blocked"]]
        pinned.sort(key=lambda c: (c["sort_order"], -(c["created_at"] or 0)))
        normal = [c for c in items if not c["pinned"] and not c["blocked"]]
        blocked = [c for c in items if c["blocked"]]
        for c in blocked:
            c["unread"] = 0
        return pinned + normal + blocked

    def _meta_map(self):
        rows = self.conn.execute(
            "SELECT number, pinned, muted, blocked, sort_order FROM convmeta"
        ).fetchall()
        return {
            r["number"]: {
                "pinned": r["pinned"],
                "muted": r["muted"],
                "blocked": r["blocked"],
                "sort_order": r["sort_order"],
            }
            for r in rows
        }

    def _next_pin_order(self):
        row = self.conn.execute("SELECT MAX(sort_order) AS m FROM convmeta WHERE pinned=1").fetchone()
        return (row["m"] or 0) + 1

    def set_pinned(self, number, pinned):
        with self.lock:
            if pinned:
                order = self._next_pin_order()
                self.conn.execute(
                    "INSERT INTO convmeta (number, pinned, sort_order) VALUES (?,1,?) "
                    "ON CONFLICT(number) DO UPDATE SET pinned=1, sort_order=?",
                    (number, order, order),
                )
            else:
                self.conn.execute(
                    "INSERT INTO convmeta (number, pinned) VALUES (?,0) "
                    "ON CONFLICT(number) DO UPDATE SET pinned=0",
                    (number,),
                )
            self.conn.commit()

    def reorder_pins(self, numbers):
        with self.lock:
            for index, number in enumerate(numbers):
                self.conn.execute(
                    "INSERT INTO convmeta (number, pinned, sort_order) VALUES (?,1,?) "
                    "ON CONFLICT(number) DO UPDATE SET pinned=1, sort_order=excluded.sort_order",
                    (number, index),
                )
            self.conn.commit()

    def set_muted(self, number, muted):
        with self.lock:
            self.conn.execute(
                "INSERT INTO convmeta (number, muted) VALUES (?,?) "
                "ON CONFLICT(number) DO UPDATE SET muted=excluded.muted",
                (number, 1 if muted else 0),
            )
            self.conn.commit()

    def set_blocked(self, number, blocked):
        with self.lock:
            self.conn.execute(
                "INSERT INTO convmeta (number, blocked) VALUES (?,?) "
                "ON CONFLICT(number) DO UPDATE SET blocked=excluded.blocked",
                (number, 1 if blocked else 0),
            )
            self.conn.commit()

    def is_muted(self, number):
        row = self.conn.execute("SELECT muted FROM convmeta WHERE number=?", (number,)).fetchone()
        return bool(row["muted"]) if row else False

    def is_blocked(self, number):
        row = self.conn.execute("SELECT blocked FROM convmeta WHERE number=?", (number,)).fetchone()
        return bool(row["blocked"]) if row else False

    def delete_conversation(self, number):
        with self.lock:
            self.conn.execute("UPDATE messages SET deleted=1 WHERE number=?", (number,))
            self.conn.execute("DELETE FROM convmeta WHERE number=?", (number,))
            self.conn.commit()

    def list_messages(self, query=""):
        if query:
            like = "%" + query + "%"
            rows = self.conn.execute(
                "SELECT * FROM messages WHERE deleted=0 AND (number LIKE ? OR content LIKE ?) ORDER BY created_at DESC",
                (like, like),
            ).fetchall()
        else:
            rows = self.conn.execute("SELECT * FROM messages WHERE deleted=0 ORDER BY created_at DESC").fetchall()
        return [dict(row) for row in rows]

    def mark_read(self, number):
        with self.lock:
            self.conn.execute(
                "UPDATE messages SET read=1 WHERE number=? AND direction='in'", (number,)
            )
            self.conn.commit()

    def unread_count(self):
        row = self.conn.execute(
            "SELECT COUNT(*) AS c FROM messages WHERE direction='in' AND read=0 AND deleted=0 "
            "AND number NOT IN (SELECT number FROM convmeta WHERE blocked=1)"
        ).fetchone()
        return row["c"] if row else 0

    def contacts_map(self):
        rows = self.conn.execute("SELECT number, name FROM contacts").fetchall()
        return {row["number"]: row["name"] for row in rows}

    def add_contact(self, number, name):
        with self.lock:
            self.conn.execute(
                "INSERT INTO contacts (number, name) VALUES (?,?) "
                "ON CONFLICT(number) DO UPDATE SET name=excluded.name",
                (number, name),
            )
            self.conn.commit()

    def list_contacts(self):
        rows = self.conn.execute("SELECT number, name FROM contacts ORDER BY name").fetchall()
        return [dict(row) for row in rows]

    def delete_contact(self, number):
        with self.lock:
            self.conn.execute("DELETE FROM contacts WHERE number=?", (number,))
            self.conn.commit()

    def export_all(self):
        rows = self.conn.execute(
            "SELECT direction, number, content, ts, created_at FROM messages ORDER BY created_at ASC"
        ).fetchall()
        return [dict(row) for row in rows]
