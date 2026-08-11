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


def test_conversations_ordered_by_recency():
    store = _fresh()
    store.add_received({"id": "A", "number": "0911", "content": "قدیمی",
                        "ts": "t", "ts_epoch": 1700000000})
    store.add_received({"id": "B", "number": "0912", "content": "میانه",
                        "ts": "t", "ts_epoch": 1700000100})
    store.add_received({"id": "C", "number": "0913", "content": "تازه",
                        "ts": "t", "ts_epoch": 1700000200})
    assert [c["number"] for c in store.conversations()] == ["0913", "0912", "0911"]


def test_conversations_last_reflects_newest_outbound():
    store = _fresh()
    store.add_received({"id": "A", "number": "0912", "content": "ورودی",
                        "ts": "t", "ts_epoch": 1700000000})
    store.add_sent("0912", "پاسخ من", status="sent")
    conv = store.conversations()[0]
    assert conv["last"] == "پاسخ من"
    assert conv["last_direction"] == "out"
    assert conv["unread"] == 1


def test_conversations_blocked_sorts_last_with_zero_unread():
    store = _fresh()
    store.add_received({"id": "A", "number": "0911", "content": "a",
                        "ts": "t", "ts_epoch": 1700000200})
    store.add_received({"id": "B", "number": "0912", "content": "b",
                        "ts": "t", "ts_epoch": 1700000100})
    store.set_blocked("0911", True)
    convs = store.conversations()
    assert [c["number"] for c in convs] == ["0912", "0911"]
    assert convs[-1]["number"] == "0911" and convs[-1]["unread"] == 0


def test_conversations_pinned_ordered_by_sort_order():
    store = _fresh()
    for i, num in enumerate(["0911", "0912", "0913"]):
        store.add_received({"id": str(i), "number": num, "content": "x",
                            "ts": "t", "ts_epoch": 1700000000 + i})
    store.set_pinned("0912", True)
    store.set_pinned("0913", True)
    store.reorder_pins(["0912", "0913"])
    convs = store.conversations()
    assert [c["number"] for c in convs[:2]] == ["0912", "0913"]
    assert convs[0]["pinned"] == 1


def test_conversations_query_matches_content():
    store = _fresh()
    store.add_received({"id": "A", "number": "0911", "content": "قرار فردا",
                        "ts": "t", "ts_epoch": 1700000000})
    store.add_received({"id": "B", "number": "0912", "content": "سلام",
                        "ts": "t", "ts_epoch": 1700000100})
    assert [c["number"] for c in store.conversations("فردا")] == ["0911"]
    store.add_contact("0912", "مریم")
    assert [c["number"] for c in store.conversations("مریم")] == ["0912"]
