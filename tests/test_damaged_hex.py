import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from core.protocol import decode_content, normalize_received, to_ucs2_hex
from service.store import Store

TEXT = "تکنولایف 🛒 خرید\nhttps://tlf1L.eu/v"
HALF_EMOJI = to_ucs2_hex(TEXT).replace("ded2", "")


def _message(content):
    return normalize_received({"message_list": [
        {"index": "LRCV7", "from": to_ucs2_hex("TechnoLife"), "subject": content,
         "received": "26,12,25,11,04,00,+3"}]})[0]


def test_half_emoji_does_not_hide_the_text():
    text = decode_content(HALF_EMOJI)
    assert text.startswith("تکنولایف ") and text.endswith("خرید\nhttps://tlf1L.eu/v")
    assert decode_content(HALF_EMOJI.upper()) == text


@pytest.mark.parametrize("cut", [1, 2, 3])
def test_cut_off_text_is_decoded(cut):
    assert decode_content(to_ucs2_hex(TEXT)[:-cut]) == TEXT[:-1]


@pytest.mark.parametrize("value", [
    "603799123456789012345678901", "62198610123", "0912123456", "deadbeef1", "سلام", "", "12345"])
def test_plain_numbers_are_left_alone(value):
    assert decode_content(value) == value


def test_stored_hex_is_repaired_once_and_not_duplicated(tmp_path):
    path = str(tmp_path / "t.db")
    store = Store(path)
    message = _message(HALF_EMOJI)
    # What the previous version stored: the raw hex, as content and in the key.
    old = {**message, "content": HALF_EMOJI}
    old.pop("raw_content")
    assert store.add_received(old)
    store.add_received({"id": "X", "number": "1", "content": "603799123456789012345678901", "ts": "t"})
    store.mark_read("TechnoLife")
    store.conn.execute("PRAGMA user_version = 1")
    store.conn.commit()
    store.conn.close()

    store = Store(path)
    assert [m["content"] for m in store.thread("TechnoLife")] == [message["content"]]
    assert store.thread("1")[0]["content"] == "603799123456789012345678901"
    assert len(store.search_messages("تکنولایف")["results"]) == 1

    assert store.add_received(message) is False
    assert store.add_received(message) is False
    assert len(store.thread("TechnoLife")) == 1
    assert store.unread_count_for("TechnoLife") == 0
