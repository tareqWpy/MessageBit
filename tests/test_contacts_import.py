import base64
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from service.contacts_import import ContactsFileError, canonical_number, parse_contacts
from tests.test_server import AUTH, client  # noqa: F401

GOOGLE_CSV = (
    "First Name,Middle Name,Last Name,Nickname,Organization Name,Notes,Labels,"
    "Phone 1 - Label,Phone 1 - Value,Phone 2 - Label,Phone 2 - Value\r\n"
    'علی,,رضایی,,,"خط یک\nخط دو",* myContacts,Mobile,0912 123 4567,Home,(021) 8888-7777\r\n'
    "Sara,,,,,,,Mobile,+98 935 111 2233 ::: 00989351112244,,\r\n"
    ",,,,Acme,,,Work,+1 (415) 555-0100,,\r\n"
    ",,,,,,,Mobile,09120000000,,\r\n"
    "Balance,,,,,,,Mobile,*780#,,\r\n"
    "NoPhone,,,,,,,,,,\r\n"
)


@pytest.mark.parametrize("raw,expected", [
    ("0912 123 4567", "+989121234567"),
    ("9121234567", "+989121234567"),
    ("989121234567", "+989121234567"),
    ("0098-912-123-4567", "+989121234567"),
    ("+98 (0)912 123 4567", "+989121234567"),
    ("\u202a+98 912\u00a0123 4567\u202c", "+989121234567"),
    ("۰۹۱۲۱۲۳۴۵۶۷", "+989121234567"),
    ("tel:+98-912-123-4567", "+989121234567"),
    ("0049 30 1234567", "+49301234567"),
    ("30001234", "30001234"),
    ("9.89121E+11", ""),
    ("*780#", ""),
    ("", ""),
])
def test_canonical_number(raw, expected):
    assert canonical_number(raw) == expected


def test_parse_google_csv():
    contacts, skipped = parse_contacts(GOOGLE_CSV.encode("utf-8"))
    assert contacts == [
        ("+989121234567", "علی رضایی"),
        ("+982188887777", "علی رضایی"),
        ("+989351112233", "Sara"),
        ("+989351112244", "Sara"),
        ("+14155550100", "Acme"),
    ]
    assert skipped == 2


def test_parse_old_google_and_outlook_csv():
    old = "Name,Given Name,Family Name,Phone 1 - Type,Phone 1 - Value\nAli R,Ali,R,Mobile,09121234567\n"
    assert parse_contacts(old.encode("utf-16"))[0] == [("+989121234567", "Ali R")]
    outlook = "First Name,Last Name,Mobile Phone,Home Phone 2\nAli,R,09121234567,02188887777\n"
    assert parse_contacts(b"\xef\xbb\xbf" + outlook.encode())[0] == [
        ("+989121234567", "Ali R"), ("+982188887777", "Ali R")]


def test_parse_vcard():
    card = (
        "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:رضا\\, دفتر\r\nN:;رضا;;;\r\n"
        "TEL;TYPE=CELL:0912 123\r\n  4567\r\nitem1.TEL:+989351112233\r\nEND:VCARD\r\n"
        "BEGIN:VCARD\r\nN:Doe;Jane;;;\r\nTEL;VALUE=uri:tel:+14155550100\r\nEND:VCARD\r\n"
    )
    contacts, skipped = parse_contacts(card.encode("utf-8"))
    assert contacts == [("+989121234567", "رضا, دفتر"), ("+989351112233", "رضا, دفتر"),
                        ("+14155550100", "Jane Doe")]
    assert skipped == 0


@pytest.mark.parametrize("raw", [b"", b"hello", b"a,b\n1,2\n", b"\x89PNG\r\n\x1a\n\xff"])
def test_rejects_other_files(raw):
    with pytest.raises(ContactsFileError):
        parse_contacts(raw)


def test_import_never_changes_existing_contacts(client):  # noqa: F811
    store = client.store
    store.add_contact("+989121234567", "داداش")
    store.add_contact("09351112233", "Sara")
    store.add_contact("+989351112244", "")
    body = {"dataurl": "data:text/csv;base64," + base64.b64encode(GOOGLE_CSV.encode()).decode()}
    expected = {"ok": True, "added": 3, "existing": 2, "different_name": 1, "skipped": 2}

    before = store.contacts_map()
    r = client.post("/api/contacts/import", json={**body, "dry_run": True}, headers=AUTH)
    assert r.json() == expected
    assert store.contacts_map() == before

    assert client.post("/api/contacts/import", json=body, headers=AUTH).json() == expected
    assert store.contacts_map() == {
        "+989121234567": "داداش",
        "09351112233": "Sara",
        "+989351112244": "Sara",
        "+982188887777": "علی رضایی",
        "+14155550100": "Acme",
    }
    again = client.post("/api/contacts/import", json=body, headers=AUTH).json()
    assert again["added"] == 0 and again["existing"] == 5


def test_import_rejects_bad_file(client):  # noqa: F811
    body = {"dataurl": "data:;base64," + base64.b64encode(b"hello").decode()}
    r = client.post("/api/contacts/import", json=body, headers=AUTH)
    assert r.status_code == 400 and r.json()["error"] == "bad_file"
