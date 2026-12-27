import datetime
import hashlib
import sqlite3
import threading
import time

from core.protocol import decode_damaged_hex, format_jalali, number_tail, display_ts, norm_fa, match_span
from service.contacts_import import canonical_number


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
CREATE TABLE IF NOT EXISTS folders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  sort_order INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS folder_chats (
  folder_id INTEGER,
  number TEXT,
  PRIMARY KEY (folder_id, number)
);
CREATE TABLE IF NOT EXISTS avatars (
  number TEXT PRIMARY KEY,
  data TEXT
);
CREATE INDEX IF NOT EXISTS idx_messages_number ON messages(number);
CREATE INDEX IF NOT EXISTS idx_messages_created ON messages(created_at);
"""


class Store:
    def __init__(self, path):
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.executescript(SCHEMA)
        self.fts = self._detect_fts()
        self._migrate()
        self.conn.commit()
        self.lock = threading.Lock()

    def _detect_fts(self):
        try:
            self.conn.execute("CREATE VIRTUAL TABLE IF NOT EXISTS _fts_probe USING fts5(x, tokenize='trigram')")
            self.conn.execute("DROP TABLE IF EXISTS _fts_probe")
            return True
        except sqlite3.OperationalError:
            return False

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
        foldercols = [r["name"] for r in self.conn.execute("PRAGMA table_info(folders)").fetchall()]
        if "enabled" not in foldercols:
            self.conn.execute("ALTER TABLE folders ADD COLUMN enabled INTEGER DEFAULT 1")
        self._rekey_received()
        version = self.conn.execute("PRAGMA user_version").fetchone()[0]
        if version < 1:
            self._build_fts()
            self.conn.execute("PRAGMA user_version = 1")
        if version < 2:
            self._repair_hex_messages()
            self.conn.execute("PRAGMA user_version = 2")

    def _repair_hex_messages(self):
        """Older versions stored the raw hex when a message was slightly damaged."""
        rows = self.conn.execute(
            "SELECT rowid, content FROM messages WHERE direction='in' "
            "AND length(content) >= 8 AND content NOT GLOB '*[^0-9A-Fa-f]*'"
        ).fetchall()
        for row in rows:
            text = decode_damaged_hex(row["content"])
            if text is None:
                continue
            self.conn.execute("UPDATE messages SET content=? WHERE rowid=?", (text, row["rowid"]))
            if self.fts:
                self.conn.execute(
                    "UPDATE msg_fts SET norm=? WHERE rowid=?", (norm_fa(text), row["rowid"])
                )

    def _build_fts(self):
        if not self.fts:
            return
        self.conn.execute("DROP TABLE IF EXISTS msg_fts")
        self.conn.execute("CREATE VIRTUAL TABLE msg_fts USING fts5(norm, tokenize='trigram')")
        rows = self.conn.execute("SELECT rowid, content FROM messages WHERE deleted=0").fetchall()
        self.conn.executemany(
            "INSERT INTO msg_fts(rowid, norm) VALUES (?,?)",
            [(r["rowid"], norm_fa(r["content"] or "")) for r in rows],
        )

    def _fts_add(self, rowid, content):
        if not self.fts:
            return
        try:
            self.conn.execute(
                "INSERT INTO msg_fts(rowid, norm) VALUES (?,?)", (rowid, norm_fa(content or ""))
            )
        except sqlite3.OperationalError:
            pass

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
            raw = message.get("raw_content")
            if raw and raw != message.get("content"):
                # Repaired messages still carry the key made from their raw hex.
                old = self._key({**message, "content": raw})
                if self.conn.execute("UPDATE messages SET id=? WHERE id=?", (key, old)).rowcount:
                    self.conn.commit()
                    return False
            created = message.get("ts_epoch") or time.time()
            content = message.get("content", "")
            cur = self.conn.execute(
                "INSERT INTO messages (id, direction, number, content, ts, created_at, read) "
                "VALUES (?,?,?,?,?,?,0)",
                (
                    key,
                    "in",
                    message.get("number", ""),
                    content,
                    message.get("ts", ""),
                    created,
                ),
            )
            self._fts_add(cur.lastrowid, content)
            self.conn.commit()
            return True

    def add_sent(self, number, content, status="sent"):
        now = time.time()
        key = "out:" + hashlib.sha1((number + content + str(now)).encode("utf-8")).hexdigest()
        ts = format_jalali(datetime.datetime.fromtimestamp(now))
        with self.lock:
            cur = self.conn.execute(
                "INSERT INTO messages (id, direction, number, content, ts, created_at, read, status) "
                "VALUES (?,?,?,?,?,?,1,?)",
                (key, "out", number, content, ts, now, status),
            )
            self._fts_add(cur.lastrowid, content)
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

    def conversations(self, query="", folder=None):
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
        if folder is not None:
            members = {
                r["number"]
                for r in self.conn.execute(
                    "SELECT number FROM folder_chats WHERE folder_id=?", (folder,)
                )
            }
            items = [c for c in items if c["number"] in members]
        pinned = [c for c in items if c["pinned"] and not c["blocked"]]
        pinned.sort(key=lambda c: (c["sort_order"], -(c["created_at"] or 0)))
        normal = [c for c in items if not c["pinned"] and not c["blocked"]]
        blocked = [c for c in items if c["blocked"]]
        for c in blocked:
            c["unread"] = 0
        return pinned + normal + blocked

    def tab_counts(self):
        meta = self._meta_map()
        unread = {}
        for r in self.conn.execute(
            "SELECT number, COUNT(*) AS c FROM messages "
            "WHERE deleted=0 AND direction='in' AND read=0 GROUP BY number"
        ).fetchall():
            unread[r["number"]] = r["c"]
        members = {}
        for r in self.conn.execute(
            "SELECT folder_id, number FROM folder_chats"
        ).fetchall():
            members.setdefault(r["number"], []).append(r["folder_id"])
        all_unread = 0
        all_unmuted = False
        folders = {}
        for number, cnt in unread.items():
            m = meta.get(number, {"muted": 0, "blocked": 0})
            if m.get("blocked"):
                continue
            muted = bool(m.get("muted"))
            all_unread += cnt
            if not muted:
                all_unmuted = True
            for fid in members.get(number, ()):
                folder = folders.setdefault(str(fid), {"unread": 0, "unmuted": False})
                folder["unread"] += cnt
                if not muted:
                    folder["unmuted"] = True
        return {"all": {"unread": all_unread, "unmuted": all_unmuted}, "folders": folders}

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

    def list_folders(self):
        rows = self.conn.execute(
            "SELECT f.id, f.name, f.sort_order, f.enabled, "
            "(SELECT COUNT(*) FROM folder_chats fc WHERE fc.folder_id=f.id) AS count "
            "FROM folders f ORDER BY f.sort_order, f.id"
        ).fetchall()
        return [dict(r) for r in rows]

    def set_folder_enabled(self, folder_id, enabled):
        with self.lock:
            self.conn.execute(
                "UPDATE folders SET enabled=? WHERE id=?", (1 if enabled else 0, folder_id)
            )
            self.conn.commit()

    def reorder_folders(self, ids):
        with self.lock:
            for index, fid in enumerate(ids):
                self.conn.execute("UPDATE folders SET sort_order=? WHERE id=?", (index, int(fid)))
            self.conn.commit()

    def delete_folders(self, ids):
        ids = [int(i) for i in ids if i is not None]
        if not ids:
            return
        with self.lock:
            marks = ",".join("?" for _ in ids)
            self.conn.execute("DELETE FROM folders WHERE id IN (%s)" % marks, ids)
            self.conn.execute("DELETE FROM folder_chats WHERE folder_id IN (%s)" % marks, ids)
            self.conn.commit()

    def create_folder(self, name):
        with self.lock:
            order = self.conn.execute(
                "SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM folders"
            ).fetchone()["n"]
            cur = self.conn.execute(
                "INSERT INTO folders (name, sort_order) VALUES (?,?)", (name, order)
            )
            self.conn.commit()
            return cur.lastrowid

    def rename_folder(self, folder_id, name):
        with self.lock:
            self.conn.execute("UPDATE folders SET name=? WHERE id=?", (name, folder_id))
            self.conn.commit()

    def delete_folder(self, folder_id):
        with self.lock:
            self.conn.execute("DELETE FROM folders WHERE id=?", (folder_id,))
            self.conn.execute("DELETE FROM folder_chats WHERE folder_id=?", (folder_id,))
            self.conn.commit()

    def add_to_folder(self, folder_id, number):
        with self.lock:
            self.conn.execute(
                "INSERT OR IGNORE INTO folder_chats (folder_id, number) VALUES (?,?)",
                (folder_id, number),
            )
            self.conn.commit()

    def remove_from_folder(self, folder_id, number):
        with self.lock:
            self.conn.execute(
                "DELETE FROM folder_chats WHERE folder_id=? AND number=?", (folder_id, number)
            )
            self.conn.commit()

    def folders_for(self, number):
        rows = self.conn.execute(
            "SELECT folder_id FROM folder_chats WHERE number=?", (number,)
        ).fetchall()
        return [r["folder_id"] for r in rows]

    def search_messages(self, query, after=None, before=None, cursor=None, limit=30):
        needle = norm_fa(query or "")
        if not needle.strip():
            return {"results": [], "next_cursor": None}
        names = self.contacts_map()
        blocked = {r["number"] for r in self.conn.execute("SELECT number FROM convmeta WHERE blocked=1")}
        conds = ["m.deleted=0"]
        params = []
        use_fts = self.fts and len(needle) >= 3
        if use_fts:
            base = ("SELECT m.id, m.number, m.content, m.created_at, m.ts, m.direction "
                    "FROM msg_fts f JOIN messages m ON m.rowid=f.rowid")
            conds.insert(0, "f.norm MATCH ?")
            params.append('"' + needle.replace('"', '""') + '"')
        else:
            base = "SELECT m.id, m.number, m.content, m.created_at, m.ts, m.direction FROM messages m"
        if after is not None:
            conds.append("m.created_at>=?")
            params.append(float(after))
        if before is not None:
            conds.append("m.created_at<?")
            params.append(float(before))
        if cursor is not None:
            conds.append("m.created_at<?")
            params.append(float(cursor))
        sql = base + " WHERE " + " AND ".join(conds) + " ORDER BY m.created_at DESC"
        rows = []
        if use_fts:
            cur = self.conn.execute(sql + " LIMIT ?", params + [limit + 1])
            rows = cur.fetchall()
        else:
            for row in self.conn.execute(sql, params):
                if needle in norm_fa(row["content"] or ""):
                    rows.append(row)
                    if len(rows) > limit:
                        break
        has_more = len(rows) > limit
        rows = rows[:limit]
        results = []
        for row in rows:
            start, length = match_span(row["content"] or "", query)
            results.append({
                "id": row["id"],
                "number": row["number"],
                "name": names.get(row["number"], ""),
                "content": row["content"],
                "mstart": start,
                "mlen": length,
                "ts": display_ts(row["ts"], row["created_at"]),
                "created_at": row["created_at"],
                "direction": row["direction"],
                "blocked": 1 if row["number"] in blocked else 0,
            })
        next_cursor = rows[-1]["created_at"] if (rows and has_more) else None
        return {"results": results, "next_cursor": next_cursor}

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

    def mark_read_ids(self, ids):
        ids = [str(i) for i in (ids or []) if i]
        if not ids:
            return
        with self.lock:
            placeholders = ",".join("?" for _ in ids)
            self.conn.execute(
                "UPDATE messages SET read=1 WHERE direction='in' AND id IN (%s)" % placeholders,
                ids,
            )
            self.conn.commit()

    def unread_count(self):
        row = self.conn.execute(
            "SELECT COUNT(*) AS c FROM messages WHERE direction='in' AND read=0 AND deleted=0 "
            "AND number NOT IN (SELECT number FROM convmeta WHERE blocked=1)"
        ).fetchone()
        return row["c"] if row else 0

    def unread_count_for(self, number):
        row = self.conn.execute(
            "SELECT COUNT(*) AS c FROM messages "
            "WHERE direction='in' AND read=0 AND deleted=0 AND number=?",
            (number,),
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

    def import_contacts(self, contacts, dry_run=False):
        """Add (number, name) pairs without touching contacts that already have a name."""
        added = existing = renamed = 0
        with self.lock:
            saved = {}
            for row in self.conn.execute("SELECT number, name FROM contacts").fetchall():
                key = canonical_number(row["number"]) or row["number"]
                if not saved.get(key, ("", ""))[1]:
                    saved[key] = (row["number"], row["name"] or "")
            for number, name in contacts:
                saved_number, saved_name = saved.get(number, (number, ""))
                if saved_name:
                    existing += 1
                    if saved_name != name:
                        renamed += 1
                    continue
                added += 1
                if not dry_run:
                    self.conn.execute(
                        "INSERT INTO contacts (number, name) VALUES (?,?) "
                        "ON CONFLICT(number) DO UPDATE SET name=excluded.name",
                        (saved_number, name),
                    )
            self.conn.commit()
        return {"added": added, "existing": existing, "different_name": renamed}

    def list_contacts(self):
        rows = self.conn.execute("SELECT number, name FROM contacts ORDER BY name").fetchall()
        return [dict(row) for row in rows]

    def delete_contact(self, number):
        with self.lock:
            self.conn.execute("DELETE FROM contacts WHERE number=?", (number,))
            self.conn.commit()

    def avatars_map(self):
        import json
        out = {}
        for r in self.conn.execute("SELECT number, data FROM avatars").fetchall():
            try:
                out[r["number"]] = json.loads(r["data"])
            except (ValueError, TypeError):
                pass
        return out

    def get_avatar(self, number):
        import json
        row = self.conn.execute(
            "SELECT data FROM avatars WHERE number=?", (number,)
        ).fetchone()
        if not row:
            return None
        try:
            return json.loads(row["data"])
        except (ValueError, TypeError):
            return None

    def set_avatar(self, number, avatar):
        import json
        with self.lock:
            if avatar is None:
                self.conn.execute("DELETE FROM avatars WHERE number=?", (number,))
            else:
                self.conn.execute(
                    "INSERT INTO avatars (number, data) VALUES (?,?) "
                    "ON CONFLICT(number) DO UPDATE SET data=excluded.data",
                    (number, json.dumps(avatar, ensure_ascii=False)),
                )
            self.conn.commit()
