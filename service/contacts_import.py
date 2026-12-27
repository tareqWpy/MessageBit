import csv
import io
import re

from core.protocol import norm_fa, to_intl


class ContactsFileError(ValueError):
    pass


# Google CSV: "Phone 1 - Value"; Outlook CSV: "Mobile Phone", "Home Phone 2", ...
_PHONE_COLUMN = re.compile(r"^phone \d+ - value$|\bphone( \d+)?$")
_FULL_NAME_COLUMNS = ["name"]
_NAME_PARTS = [
    ["name prefix", "title"],
    ["first name", "given name"],
    ["middle name", "additional name"],
    ["last name", "family name"],
    ["name suffix", "suffix"],
]
_FALLBACK_NAME_COLUMNS = ["file as", "nickname", "organization name", "organization 1 - name", "company"]


def canonical_number(value):
    """Normalize a phone number to the form the app stores, or "" if it is not one."""
    text = norm_fa(str(value or "")).strip()
    if text.startswith("tel:"):
        text = text[4:]
    if any(ch.isalpha() or ch in "*#" for ch in text):
        return ""
    kept = "".join(ch for ch in text if ch in "0123456789+")
    digits = kept.replace("+", "")
    if not 3 <= len(digits) <= 15:
        return ""
    if kept.startswith("+") or digits.startswith("00"):
        if not kept.startswith("+"):
            digits = digits[2:]
        if digits.startswith("980"):
            digits = "98" + digits[3:]
        return "+" + digits
    if len(digits) == 10 and digits.startswith("9"):
        return "+98" + digits
    return to_intl(digits)


def _decode(raw):
    encoding = "utf-16" if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8-sig"
    try:
        return raw.decode(encoding)
    except UnicodeDecodeError:
        raise ContactsFileError("bad_file")


def _clean_name(value):
    return " ".join(str(value or "").split())


def _parse_csv(text):
    header = text.split("\n", 1)[0]
    delimiter = max(",;\t", key=header.count)
    try:
        rows = list(csv.reader(io.StringIO(text, newline=""), delimiter=delimiter))
    except csv.Error:
        raise ContactsFileError("bad_file")
    columns = [c.strip().lower() for c in rows[0]] if rows else []
    phone_columns = [i for i, c in enumerate(columns) if _PHONE_COLUMN.search(c)]
    if not phone_columns:
        raise ContactsFileError("bad_file")

    for row in rows[1:]:
        fields = {}
        for column, value in zip(columns, row):
            fields.setdefault(column, _clean_name(value))

        def first(names):
            return next((fields[n] for n in names if fields.get(n)), "")

        name = (
            first(_FULL_NAME_COLUMNS)
            or " ".join(p for p in map(first, _NAME_PARTS) if p)
            or first(_FALLBACK_NAME_COLUMNS)
        )
        phones = []
        for index in phone_columns:
            if index < len(row):
                # Google joins several numbers of the same type with " ::: "
                phones += [p for p in row[index].split(":::") if p.strip()]
        yield name, phones


def _vcard_unescape(value):
    return re.sub(r"\\(.)", lambda m: " " if m.group(1) in "nN" else m.group(1), value)


def _parse_vcard(text):
    text = re.sub(r"\r\n?", "\n", text)
    text = re.sub(r"\n[ \t]", "", text)
    fields, phones = {}, []
    for line in text.split("\n"):
        head, _, value = line.partition(":")
        prop = head.split(";", 1)[0].rsplit(".", 1)[-1].strip().upper()
        if prop == "BEGIN":
            fields, phones = {}, []
        elif prop == "TEL":
            if value.strip():
                phones.append(value)
        elif prop in ("FN", "NICKNAME", "ORG"):
            fields.setdefault(prop, _clean_name(_vcard_unescape(value).strip(";")))
        elif prop == "N":
            parts = [_vcard_unescape(p) for p in re.split(r"(?<!\\);", value)] + [""] * 5
            family, given, middle, prefix, suffix = parts[:5]
            fields.setdefault(prop, _clean_name(" ".join([prefix, given, middle, family, suffix])))
        elif prop == "END":
            name = next((fields[k] for k in ("FN", "N", "NICKNAME", "ORG") if fields.get(k)), "")
            yield name, phones


def parse_contacts(raw):
    """Parse a Google Contacts export (Google CSV, Outlook CSV or vCard).

    Returns (contacts, skipped): contacts is a list of (number, name) with unique
    numbers, skipped counts the entries that have no name or no usable number.
    """
    text = _decode(raw)
    is_vcard = text.lstrip()[:11].upper() == "BEGIN:VCARD"
    contacts = {}
    skipped = 0
    for name, phones in (_parse_vcard if is_vcard else _parse_csv)(text):
        for phone in phones:
            number = canonical_number(phone)
            if number and name:
                contacts.setdefault(number, name)
            else:
                skipped += 1
    return list(contacts.items()), skipped
