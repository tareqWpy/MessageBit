import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from core.protocol import (
    to_ucs2_hex,
    decode_content,
    looks_like_ucs2_hex,
    normalize_received,
    now_sms_time,
    clean_number,
    parse_sms_time,
    format_jalali,
    send_succeeded,
    expand_ids,
    to_intl,
    norm_fa,
    match_span,
)
from core.mock import MockModem
from service.store import Store
from service.poller import Poller
from service.presence import should_suppress, attending


def test_ucs2_roundtrip():
    assert to_ucs2_hex("سلام") == "0633064406270645"
    assert decode_content("0633064406270645") == "سلام"


def test_ucs2_detection():
    assert looks_like_ucs2_hex("0633064406270645")
    assert not looks_like_ucs2_hex("hello world")
    assert not looks_like_ucs2_hex("abc")


def test_decode_passthrough_plain_text():
    assert decode_content("Your code is 1234") == "Your code is 1234"


def test_now_sms_time_format():
    parts = now_sms_time("+3.5").split(",")
    assert len(parts) == 7
    assert parts[6] == "+3.5"


def test_normalize_nested_structure():
    raw = {"messages": {"message": [
        {"id": "LRCV1", "number": "0912,", "content": to_ucs2_hex("سلام"), "sms_time": "26,8,8,10,0,0"},
    ]}}
    out = normalize_received(raw)
    assert len(out) == 1
    assert out[0]["id"] == "LRCV1"
    assert out[0]["number"] == "0912"
    assert out[0]["content"] == "سلام"
    assert out[0]["direction"] == "in"


def test_normalize_real_device_payload():
    raw = {
        "message_list": [
            {
                "index": "LRCV1",
                "from": "003B002B003900380039003300380033003400350031003400340035",
                "subject": "0633064406270645",
                "received": "26,08,08,21,13,58,+3",
                "status": "0",
                "message_type": "0",
                "class_type": "0",
            }
        ],
        "sms_nv_rev_num": "1",
    }
    out = normalize_received(raw)
    assert len(out) == 1
    assert out[0]["id"] == "LRCV1"
    assert out[0]["number"] == "+989383451445"
    assert out[0]["content"] == "سلام"
    assert out[0]["ts"] == "1405/05/17 21:13"


def test_normalize_empty_inbox():
    assert normalize_received({"message_list": [], "sms_nv_rev_num": "0"}) == []


def test_clean_number_numeric():
    assert clean_number(to_ucs2_hex(";+989383451445")) == "+989383451445"
    assert clean_number("09121234567") == "09121234567"


def test_clean_number_alphanumeric_sender():
    assert clean_number(to_ucs2_hex("irancell")) == "irancell"
    assert clean_number(to_ucs2_hex("BANK-MELLI")) == "BANK-MELLI"


def test_parse_and_jalali():
    dt = parse_sms_time("26,08,08,21,13,58,+3")
    assert dt is not None
    assert (dt.year, dt.month, dt.day) == (2026, 8, 8)
    assert format_jalali(dt) == "1405/05/17 21:13"


def test_parse_bad_time():
    assert parse_sms_time("garbage") is None


def test_alphanumeric_end_to_end():
    raw = {"message_list": [
        {"index": "LRCV9", "from": to_ucs2_hex("irancell"),
         "subject": to_ucs2_hex("اینترنت فعال شد"), "received": "26,08,08,10,0,0,+3"},
    ]}
    out = normalize_received(raw)
    assert out[0]["number"] == "irancell"
    assert out[0]["content"] == "اینترنت فعال شد"
    assert out[0]["ts"] == "1405/05/17 10:00"


def test_to_intl_iran():
    assert to_intl("09383451445") == "+989383451445"
    assert to_intl("0912 123 4567") == "+989121234567"
    assert to_intl("+989383451445") == "+989383451445"
    assert to_intl("989383451445") == "+989383451445"
    assert to_intl("irancell") == "irancell"
    assert to_intl("20008") == "20008"


def test_clean_number_strips_punctuation():
    assert clean_number(to_ucs2_hex(";.IRANCELL.")) == "IRANCELL"
    assert clean_number(to_ucs2_hex(";E-Charge")) == "E-Charge"


def test_expand_multipart_ids():
    ids = ["LRCV7,LRCV9,LRCV8,LRCV11,LRCV12,LRCV10,LRCV13,", "LRCV1"]
    assert expand_ids(ids) == ["LRCV7", "LRCV9", "LRCV8", "LRCV11", "LRCV12", "LRCV10", "LRCV13", "LRCV1"]
    assert expand_ids(["LRCV1", "LRCV1"]) == ["LRCV1"]


def test_multipart_message_normalize():
    raw = {"message_list": [
        {"index": "LRCV7,LRCV9,LRCV8,", "from": to_ucs2_hex(";E-Charge"),
         "subject": to_ucs2_hex("متن بلند چندبخشی"), "received": "26,08,08,21,24,51,+3"},
    ]}
    out = normalize_received(raw)
    assert out[0]["number"] == "E-Charge"
    assert out[0]["content"] == "متن بلند چندبخشی"
    assert out[0]["id"] == "LRCV7,LRCV9,LRCV8,"


def test_send_succeeded():
    assert send_succeeded({"result": "ok"}) is True
    assert send_succeeded({"result": "1"}) is True
    assert send_succeeded({"status": "fail"}) is False
    assert send_succeeded({"raw": "x"}) is True


def test_store_dedupe():
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        msg = {"id": "LRCV1", "number": "0912", "content": "hi", "ts": "x", "direction": "in"}
        assert store.add_received(msg) is True
        assert store.add_received(msg) is False
        assert len(store.list_messages()) == 1


def test_reused_device_index_does_not_drop_new_message():
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        old = {"id": "LRCV1", "number": "0912", "content": "قدیمی", "ts": "1405/05/17 10:00", "direction": "in"}
        assert store.add_received(old) is True
        new = {"id": "LRCV1", "number": "0912", "content": "جدید", "ts": "1405/05/17 11:00", "direction": "in"}
        assert store.add_received(new) is True
        assert sorted(m["content"] for m in store.list_messages()) == ["جدید", "قدیمی"]


def test_identical_consecutive_messages_both_kept():
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        m1 = {"id": "LRCV5", "number": "0912", "content": "سلام", "ts": "1405/05/17 10:00", "direction": "in"}
        m2 = {"id": "LRCV6", "number": "0912", "content": "سلام", "ts": "1405/05/17 10:00", "direction": "in"}
        assert store.add_received(m1) is True
        assert store.add_received(m2) is True
        assert store.add_received(m1) is False
        assert store.add_received(m2) is False
        assert len(store.list_messages()) == 2


def test_legacy_key_migration_rekeys_and_dedupes():
    with tempfile.TemporaryDirectory() as d:
        path = os.path.join(d, "t.db")
        store = Store(path)
        with store.lock:
            store.conn.execute(
                "INSERT INTO messages (id, direction, number, content, ts, created_at, read) "
                "VALUES ('in:LRCV1','in','0912','سلام','1405/05/17 10:00',1000.0,0)"
            )
            store.conn.commit()
        store.conn.close()
        store2 = Store(path)
        again = {"id": "LRCV1", "number": "0912", "content": "سلام", "ts": "1405/05/17 10:00", "direction": "in"}
        assert store2.add_received(again) is False
        assert len(store2.list_messages()) == 1


def test_delete_message_tombstone_hides_and_prevents_resurrection():
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        m = {"id": "LRCV1", "number": "0912", "content": "باید حذف شود", "ts": "1405/05/17 10:00", "direction": "in"}
        assert store.add_received(m) is True
        key = store._key(m)
        store.delete_message(key)
        assert store.thread("0912") == []
        assert store.unread_count() == 0
        # modem still has it -> next poll re-adds -> must stay hidden (tombstone dedupe)
        assert store.add_received(m) is False
        assert store.thread("0912") == []


def test_norm_fa_unifies_variants():
    assert norm_fa("كيك") == norm_fa("کیک")
    assert norm_fa("۱۲۳") == "123"
    assert norm_fa("می‌روم") == "میروم"


def test_match_span_maps_to_original_text():
    text = "سلام، می‌روم خانه"
    start, length = match_span(text, "میروم")
    assert start >= 0
    assert text[start:start + length] == "می‌روم"
    assert match_span(text, "نیست")[0] == -1


def _seed_search_store(store):
    base = 1_700_000_000
    rows = [
        ("0911", "سلام خوبی", 0),
        ("0911", "قرار فردا ساعت پنج", 50),
        ("0912", "سلام دوست من", 100),
        ("0913", "سلام از بلاک", 200),
    ]
    for i, (num, txt, off) in enumerate(rows):
        store.add_received({"id": str(i), "number": num, "content": txt,
                            "ts": "1403/01/01 10:00", "ts_epoch": base + off})
    return base


def test_search_finds_across_all_chats_and_bolds():
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        _seed_search_store(store)
        res = store.search_messages("سلام")["results"]
        assert len(res) == 3
        for r in res:
            seg = r["content"][r["mstart"]:r["mstart"] + r["mlen"]]
            assert seg == "سلام"


def test_search_includes_blocked_chats():
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        _seed_search_store(store)
        store.set_blocked("0913", True)
        nums = {r["number"] for r in store.search_messages("سلام")["results"]}
        assert "0913" in nums
        assert any(r["blocked"] for r in store.search_messages("سلام")["results"])


def test_folders_filter_and_delete_keeps_chats():
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        for i, num in enumerate(["0911", "0912", "0913"]):
            store.add_received({"id": str(i), "number": num, "content": "x",
                                "ts": "1403/01/01 10:00", "ts_epoch": 1700000000 + i})
        fid = store.create_folder("کار")
        store.add_to_folder(fid, "0911")
        store.add_to_folder(fid, "0913")
        assert store.list_folders()[0]["count"] == 2
        assert sorted(c["number"] for c in store.conversations(folder=fid)) == ["0911", "0913"]
        assert store.folders_for("0911") == [fid]
        store.remove_from_folder(fid, "0913")
        assert [c["number"] for c in store.conversations(folder=fid)] == ["0911"]
        store.delete_folder(fid)
        assert store.list_folders() == []
        assert len(store.conversations()) == 3


def test_folder_enable_reorder_bulk_delete():
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        a = store.create_folder("A")
        b = store.create_folder("B")
        c = store.create_folder("C")
        store.reorder_folders([c, a, b])
        assert [f["name"] for f in store.list_folders()] == ["C", "A", "B"]
        store.set_folder_enabled(a, False)
        assert [f for f in store.list_folders() if f["id"] == a][0]["enabled"] == 0
        store.delete_folders([a, b])
        assert [f["name"] for f in store.list_folders()] == ["C"]


def test_search_pagination_and_date_filter():
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        base = _seed_search_store(store)
        p1 = store.search_messages("سلام", limit=2)
        assert len(p1["results"]) == 2 and p1["next_cursor"] is not None
        p2 = store.search_messages("سلام", limit=2, cursor=p1["next_cursor"])
        assert len(p2["results"]) == 1 and p2["next_cursor"] is None
        only_late = store.search_messages("سلام", after=base + 150)["results"]
        assert [r["number"] for r in only_late] == ["0913"]


def test_delete_conversation_tombstone_no_resurrection():
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        m = {"id": "LRCV1", "number": "0912", "content": "x", "ts": "1405/05/17 10:00", "direction": "in"}
        store.add_received(m)
        store.delete_conversation("0912")
        assert store.conversations() == []
        assert store.add_received(m) is False
        assert store.conversations() == []


def test_backoff_interval_grows_when_idle_and_quiet():
    modem = MockModem()
    presence = {"focused": False, "hidden": False}
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        poller = Poller(modem, store, interval=10, active_interval=5, max_interval=60,
                        presence=presence)
        poller._empty_streak = 0
        assert poller.current_interval() == 10
        poller._empty_streak = 1
        assert poller.current_interval() == 20
        poller._empty_streak = 3
        assert poller.current_interval() == 60
        poller._empty_streak = 8
        assert poller.current_interval() == 60
        presence["focused"] = True
        assert poller.current_interval() == 5


def test_store_unread_and_conversations():
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        store.add_received({"id": "LRCV1", "number": "0912", "content": "a", "ts": "1", "direction": "in"})
        store.add_received({"id": "LRCV2", "number": "0912", "content": "b", "ts": "2", "direction": "in"})
        assert store.unread_count() == 2
        convs = store.conversations()
        assert convs[0]["number"] == "0912"
        assert convs[0]["unread"] == 2
        store.mark_read("0912")
        assert store.unread_count() == 0


def test_store_contacts():
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        store.add_contact("0912", "علی")
        assert store.contacts_map()["0912"] == "علی"
        store.add_contact("0912", "علی رضایی")
        assert store.contacts_map()["0912"] == "علی رضایی"


def test_poller_drains_over_threshold():
    modem = MockModem()
    for i in range(30):
        modem.inject("0999", "m{}".format(i))
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        poller = Poller(modem, store, interval=1, auto_delete=True, keep_on_device=20)
        poller._tick()
        assert len(modem.deleted) > 0
        assert store.unread_count() == len(store.list_messages())


def test_inbox_drain_deletes_oldest_keeps_newest():
    modem = MockModem()
    modem._inbox = []
    for i in range(1, 13):
        modem._inbox.append(
            {
                "index": "LRCV{}".format(i),
                "from": to_ucs2_hex("0912"),
                "subject": to_ucs2_hex("m{}".format(i)),
                "received": "26,08,08,10,{:02d},00,+3".format(i),
            }
        )
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        poller = Poller(modem, store, auto_delete=True, keep_on_device=5, drain_outbox=False)
        poller._tick()
        kept = sorted(int(m["index"][4:]) for m in modem._inbox)
        assert kept == [8, 9, 10, 11, 12]
        assert "LRCV1" in modem.deleted and "LRCV7" in modem.deleted


def test_first_sync_does_not_notify_but_later_does():
    modem = MockModem()
    fired = []
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        poller = Poller(modem, store, auto_delete=False, drain_outbox=False,
                        on_new=lambda msgs: fired.append(len(msgs)))
        poller._tick()
        assert fired == []
        modem.inject("09120000000", "پیام بعد از اجرا")
        poller._tick()
        assert fired == [1]


def test_mock_send_returns_status_tuple():
    modem = MockModem()
    ok, response = modem.send("0912", "سلام")
    assert ok is True
    assert modem.sent[0]["number"] == "0912"


def test_status_code_3_is_sent_not_delivered():
    from core.protocol import device_status_to_state
    assert device_status_to_state("3") == "sent"


def test_send_success_uses_cmd_status_result():
    assert send_succeeded({"sms_cmd": "4", "sms_cmd_status_result": "3"}) is True
    assert send_succeeded({"sms_cmd": "4", "sms_cmd_status_result": "5"}) is False


def test_outbox_status_sync_marks_sent():
    modem = MockModem()
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        poller = Poller(modem, store, auto_delete=False, drain_outbox=False)
        modem.send("09121234567", "پیام یک")
        store.add_sent("09121234567", "پیام یک", status="pending")
        poller._sync_outbox()
        row = [m for m in store.list_messages() if m["direction"] == "out"][0]
        assert row["status"] == "sent"


def test_outbox_deletes_after_archived():
    modem = MockModem()
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        poller = Poller(modem, store, auto_delete=False, drain_outbox=True, keep_sent_on_device=99)
        modem.send("09121234567", "پیام آرشیو")
        store.add_sent("09121234567", "پیام آرشیو", status="sent")
        assert len(modem._outbox) == 1
        poller._sync_outbox()
        assert len(modem._outbox) == 0
        row = [m for m in store.list_messages() if m["direction"] == "out"][0]
        assert row["status"] == "sent"


def test_outbox_buffer_drain():
    modem = MockModem()
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        poller = Poller(modem, store, auto_delete=False, drain_outbox=True, keep_sent_on_device=3)
        for i in range(8):
            modem.send("0912", "m{}".format(i))
        poller._sync_outbox()
        assert len(modem._outbox) == 3


def test_mock_outbox_drain():
    modem = MockModem()
    modem.send("0912", "یک")
    modem.send("0912", "دو")
    flag, data = modem.discover_sent()
    assert flag == "GET_SENT_SMS_LOCAL"
    assert len(data["message_list"]) == 2
    removed = modem.drain_sent()
    assert removed == 2
    assert modem.discover_sent()[1]["message_list"] == []


def test_suppress_when_attending_active_chat():
    # focused, same chat, active 5s ago, threshold 30s, fresh presence -> suppress
    assert should_suppress(True, "0912", "0912", 5, 30, 2) is True


def test_notify_when_not_focused():
    assert should_suppress(False, "0912", "0912", 5, 30, 2) is False


def test_notify_when_in_different_chat():
    assert should_suppress(True, "0912", "0999", 5, 30, 2) is False


def test_notify_when_idle_beyond_threshold():
    # idle 45s >= 30s threshold -> notify even if focused and in the chat
    assert should_suppress(True, "0912", "0912", 45, 30, 2) is False


def test_notify_when_presence_is_stale():
    assert should_suppress(True, "0912", "0912", 5, 30, 30) is False


def test_attending_flag():
    assert attending(True, 5, 30) is True
    assert attending(True, 45, 30) is False
    assert attending(False, 1, 30) is False


def test_adaptive_interval_fast_when_active():
    modem = MockModem()
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        presence = {"hidden": False, "focused": True}
        poller = Poller(modem, store, interval=15, active_interval=7, presence=presence)
        assert poller.current_interval() == 7
        presence["focused"] = False
        assert poller.current_interval() == 15
        presence["focused"] = True
        presence["hidden"] = True
        assert poller.current_interval() == 15


def test_pin_mute_delete_conversation():
    with tempfile.TemporaryDirectory() as d:
        store = Store(os.path.join(d, "t.db"))
        store.add_received({"id": "LRCV1", "number": "0912", "content": "a", "ts": "1", "direction": "in"})
        store.add_received({"id": "LRCV2", "number": "0999", "content": "b", "ts": "2", "direction": "in"})
        store.set_pinned("0999", True)
        convs = store.conversations()
        assert convs[0]["number"] == "0999"
        assert convs[0]["pinned"] == 1
        store.set_muted("0912", True)
        assert store.is_muted("0912") is True
        store.delete_conversation("0912")
        numbers = [c["number"] for c in store.conversations()]
        assert numbers == ["0999"]
