import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from service.store import Store


def _fresh():
    d = tempfile.mkdtemp()
    return Store(os.path.join(d, "t.db"))


def _seed(store):
    store.add_received({"id": "LRCV1", "number": "0912", "content": "یک",
                        "ts": "1405/05/17 10:00", "ts_epoch": 1700000000})
    store.add_received({"id": "LRCV2", "number": "0912", "content": "دو",
                        "ts": "1405/05/17 10:01", "ts_epoch": 1700000060})
    store.add_received({"id": "LRCV3", "number": "0999", "content": "سه",
                        "ts": "1405/05/17 10:02", "ts_epoch": 1700000120})


def test_mark_read_ids_reads_only_selected():
    store = _fresh()
    _seed(store)
    ids = [m["id"] for m in store.thread("0912")]
    store.mark_read_ids([ids[0]])
    assert store.unread_count_for("0912") == 1
    assert store.unread_count() == 2


def test_mark_read_ids_ignores_empty_and_outbound():
    store = _fresh()
    _seed(store)
    out_key = store.add_sent("0912", "خروجی", status="sent")
    store.mark_read_ids([])
    assert store.unread_count() == 3
    store.mark_read_ids([out_key, None, ""])
    assert store.unread_count() == 3


def test_unread_count_for_scopes_to_number():
    store = _fresh()
    _seed(store)
    assert store.unread_count_for("0912") == 2
    assert store.unread_count_for("0999") == 1
    assert store.unread_count_for("0000") == 0


def test_unread_count_excludes_blocked():
    store = _fresh()
    _seed(store)
    assert store.unread_count() == 3
    store.set_blocked("0912", True)
    assert store.unread_count() == 1


def test_mark_read_clears_conversation():
    store = _fresh()
    _seed(store)
    store.mark_read("0912")
    assert store.unread_count_for("0912") == 0
    assert store.unread_count() == 1


def test_match_outbox_uses_number_tail():
    store = _fresh()
    key = store.add_sent("+989121234567", "سلام", status="sent")
    assert store.match_outbox("09121234567", "سلام") == key
    assert store.match_outbox("09121234567", "متن دیگر") is None


def test_match_outbox_prefers_number_tail_over_first():
    store = _fresh()
    store.add_sent("+989000000000", "مشترک", status="sent")
    right = store.add_sent("+989121234567", "مشترک", status="sent")
    assert store.match_outbox("09121234567", "مشترک") == right


def test_status_lifecycle_and_pending_outbox():
    store = _fresh()
    key = store.add_sent("0912", "در صف", status="pending")
    pending = store.pending_outbox()
    assert [p["id"] for p in pending] == [key]
    store.set_status(key, "delivered")
    assert store.pending_outbox() == []
    row = [m for m in store.list_messages() if m["id"] == key][0]
    assert row["status"] == "delivered"


def test_delete_messages_tombstones_batch():
    store = _fresh()
    _seed(store)
    ids = [m["id"] for m in store.thread("0912")]
    store.delete_messages(ids)
    assert store.thread("0912") == []
    assert store.unread_count() == 1
