import datetime
import json
import time

import requests
from requests.auth import HTTPDigestAuth


class ModemError(Exception):
    pass


class ModemOffline(ModemError):
    pass


class Modem:
    def __init__(self, ip, username, password, timeout=10, retries=3, backoff=1.5):
        self.ip = ip
        self.auth = HTTPDigestAuth(username, password)
        self.timeout = timeout
        self.retries = retries
        self.backoff = backoff

    def _url(self):
        return "http://{}/xml_action.cgi?method=post&module=duster&file=json_message_set{}".format(
            self.ip, int(time.time() * 1000)
        )

    def _headers(self):
        base = "http://{}".format(self.ip)
        return {
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "X-Requested-With": "XMLHttpRequest",
            "Accept": "application/json, text/javascript, */*; q=0.01",
            "Origin": base,
            "Referer": base + "/",
        }

    def _post(self, payload, retries=None):
        attempts = self.retries if retries is None else retries
        body = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        last = None
        delay = 1.0
        for attempt in range(attempts):
            try:
                response = requests.post(
                    self._url(),
                    data=body,
                    headers=self._headers(),
                    auth=self.auth,
                    timeout=self.timeout,
                )
                response.raise_for_status()
                text = response.text.strip()
                try:
                    return json.loads(text)
                except ValueError:
                    return {"raw": text}
            except requests.exceptions.ConnectionError as error:
                last = ModemOffline(str(error))
            except requests.exceptions.Timeout as error:
                last = ModemOffline(str(error))
            except requests.exceptions.RequestException as error:
                last = ModemError(str(error))
            if attempt < attempts - 1:
                time.sleep(delay)
                delay *= self.backoff
        raise last

    def fetch_received_raw(self, page=1, per_page=100):
        return self._post(
            {"message_flag": "GET_RCV_SMS_LOCAL", "page_number": page, "data_per_page": str(per_page)}
        )

    def fetch_sent_raw(self, page=1, per_page=100):
        return self._post(
            {"message_flag": "GET_SEND_SMS_LOCAL", "page_number": page, "data_per_page": str(per_page)}
        )

    def fetch_draft_raw(self, page=1, per_page=100):
        return self._post(
            {"message_flag": "GET_DRAFT_SMS_LOCAL", "page_number": page, "data_per_page": str(per_page)}
        )

    def fetch_received(self, page=1, per_page=100):
        return normalize_received(self.fetch_received_raw(page, per_page))

    def discover_sent(self):
        for flag in SENT_FLAGS:
            try:
                data = self._post(
                    {"message_flag": flag, "page_number": 1, "data_per_page": "100"}, retries=1
                )
            except ModemError:
                continue
            if isinstance(data, dict) and isinstance(data.get("message_list"), list):
                return flag, data
        return None, {}

    def fetch_sent(self):
        flag, data = self.discover_sent()
        if not flag:
            return []
        return normalize_sent(data)

    def drain_sent(self):
        items = self.fetch_sent()
        ids = [item["id"] for item in items if item["id"]]
        if not ids:
            return 0
        self.delete(ids, mem_store="1")
        return len(ids)

    def send(self, number, text, tz_offset="+3.5"):
        payload = {
            "send_from_draft_id": "",
            "message_flag": "SEND_SMS",
            "sms_cmd": "4",
            "contacts": str(number) + ",",
            "content": to_ucs2_hex(text),
            "encode_type": "UNICODE",
            "sms_time": now_sms_time(tz_offset),
        }
        response = self._post(payload)
        return send_succeeded(response), response

    def delete(self, ids, mem_store="1", tags="1"):
        flat = expand_ids(ids)
        if not flat:
            return {"result": "noop"}
        payload = {
            "message_flag": "DELETE_SMS",
            "sms_cmd": "6",
            "tags": str(tags),
            "mem_store": str(mem_store),
            "delete_message_id": ",".join(flat) + ",,",
        }
        return self._post(payload)


SENT_FLAGS = [
    "GET_SENT_SMS_LOCAL",
    "GET_SEND_SMS_LOCAL",
    "GET_SND_SMS_LOCAL",
    "GET_SEND_SMS",
    "GET_LOC_SEND_SMS",
]


def expand_ids(ids):
    flat = []
    for value in ids:
        for part in str(value).split(","):
            part = part.strip()
            if part and part not in flat:
                flat.append(part)
    return flat


def send_succeeded(response):
    if not isinstance(response, dict):
        return False
    if "sms_cmd_status_result" in response:
        return str(response["sms_cmd_status_result"]).strip() == "3"
    for key in ("result", "status", "ret", "code", "success"):
        if key in response:
            value = str(response[key]).strip().lower()
            return value in ("0", "ok", "true", "success", "1")
    return True


def to_ucs2_hex(text):
    return text.encode("utf-16-be").hex()


def looks_like_ucs2_hex(value):
    if not isinstance(value, str):
        return False
    if len(value) < 4 or len(value) % 4 != 0:
        return False
    return all(c in "0123456789abcdefABCDEF" for c in value)


def _is_common_char(ch):
    code = ord(ch)
    return (
        ch in "\n\r\t"
        or 0x20 <= code < 0x250          # Latin
        or 0x600 <= code < 0x700        # Arabic and Persian
        or 0x2000 <= code < 0x2C00      # punctuation and symbols
        or 0xFB50 <= code < 0xFFFE      # presentation forms, variation selectors
        or code >= 0x1F000              # emoji
    )


def decode_damaged_hex(value):
    """Decode UCS2 hex that is cut short or has half an emoji in it.

    Returns None when the value does not look like encoded text, so that a long
    number written in a message is not turned into random characters.
    """
    if not isinstance(value, str) or len(value) < 8:
        return None
    if any(c not in "0123456789abcdefABCDEF" for c in value):
        return None
    whole = value[: len(value) - len(value) % 4]
    text = bytes.fromhex(whole).decode("utf-16-be", errors="replace")
    if sum(map(_is_common_char, text)) < 0.9 * len(text):
        return None
    return text


def decode_content(value):
    if looks_like_ucs2_hex(value):
        try:
            return bytes.fromhex(value).decode("utf-16-be")
        except (ValueError, UnicodeDecodeError):
            pass
    text = decode_damaged_hex(value)
    return value if text is None else text


def now_sms_time(tz_offset="+3.5"):
    t = time.localtime()
    return "{},{},{},{},{},{},{}".format(
        t.tm_year % 100, t.tm_mon, t.tm_mday, t.tm_hour, t.tm_min, t.tm_sec, tz_offset
    )


ID_KEYS = ["index", "id", "sms_id", "msg_id", "message_id"]
NUMBER_KEYS = ["from", "number", "phone", "contacts", "address", "sms_number"]
CONTENT_KEYS = ["subject", "content", "sms_content", "body", "message", "text"]
TIME_KEYS = ["received", "sms_time", "time", "date", "receive_time", "timestamp"]


def _first(item, keys):
    for key in keys:
        if key in item and item[key] not in (None, ""):
            return item[key]
    return ""


def clean_number(value):
    decoded = decode_content(str(value)).strip()
    while decoded[:1] in (";", ",", " ", "\t"):
        decoded = decoded[1:]
    decoded = decoded.strip()
    if any(ch.isalpha() for ch in decoded):
        return decoded.strip(";,. \t")
    kept = "".join(ch for ch in decoded if ch.isdigit() or ch == "+")
    return kept or decoded


def _to_jalali(gy, gm, gd):
    g_days = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy - 1600
    gm2 = gm - 1
    gd2 = gd - 1
    days = 365 * gy2 + (gy2 + 3) // 4 - (gy2 + 99) // 100 + (gy2 + 399) // 400
    days += g_days[gm2] + gd2
    if gm2 > 1 and ((gy % 4 == 0 and gy % 100 != 0) or gy % 400 == 0):
        days += 1
    days -= 79
    j_np = days // 12053
    days = days % 12053
    jy = 979 + 33 * j_np + 4 * (days // 1461)
    days %= 1461
    if days >= 366:
        jy += (days - 1) // 365
        days = (days - 1) % 365
    if days < 186:
        jm = 1 + days // 31
        jd = 1 + days % 31
    else:
        jm = 7 + (days - 186) // 30
        jd = 1 + (days - 186) % 30
    return jy, jm, jd


def parse_sms_time(value):
    parts = str(value).split(",")
    if len(parts) < 6:
        return None
    try:
        yy, mm, dd, hh, mi, ss = [int(x) for x in parts[:6]]
    except ValueError:
        return None
    year = 2000 + yy if yy < 100 else yy
    try:
        return datetime.datetime(year, mm, dd, hh, mi, ss)
    except ValueError:
        return None


def format_jalali(dt):
    jy, jm, jd = _to_jalali(dt.year, dt.month, dt.day)
    return "{:04d}/{:02d}/{:02d} {:02d}:{:02d}".format(jy, jm, jd, dt.hour, dt.minute)


def display_ts(ts, created_at=None):
    ts = str(ts or "").strip()
    if len(ts) == 16 and ts[4] == "/" and ts[7] == "/" and ts[10] == " ":
        return ts
    if "," in ts:
        dt = parse_sms_time(ts)
        if dt:
            return format_jalali(dt)
    if created_at:
        try:
            return format_jalali(datetime.datetime.fromtimestamp(float(created_at)))
        except (ValueError, OSError, OverflowError):
            pass
    return ts


LIST_KEYS = ["message_list", "messages", "message", "sms_list", "list"]


def find_message_list(obj):
    if isinstance(obj, dict):
        for key in LIST_KEYS:
            value = obj.get(key)
            if isinstance(value, list) and value and all(isinstance(x, dict) for x in value):
                return value
    if isinstance(obj, list):
        if obj and all(isinstance(x, dict) for x in obj):
            return obj
        for element in obj:
            found = find_message_list(element)
            if found is not None:
                return found
    elif isinstance(obj, dict):
        for value in obj.values():
            found = find_message_list(value)
            if found is not None:
                return found
    return None


def normalize_received(raw):
    items = find_message_list(raw) or []
    result = []
    for item in items:
        raw_ts = str(_first(item, TIME_KEYS))
        dt = parse_sms_time(raw_ts)
        raw_content = str(_first(item, CONTENT_KEYS))
        result.append(
            {
                "id": str(_first(item, ID_KEYS)),
                "number": clean_number(_first(item, NUMBER_KEYS)),
                "content": decode_content(raw_content),
                "raw_content": raw_content,
                "ts": format_jalali(dt) if dt else raw_ts,
                "ts_epoch": dt.timestamp() if dt else None,
                "direction": "in",
            }
        )
    return result


DELIVERED_CODES = set()
FAILED_CODES = set()


def device_status_to_state(code):
    code = str(code).strip()
    if code in DELIVERED_CODES:
        return "delivered"
    if code in FAILED_CODES:
        return "failed"
    return "sent"


def normalize_sent(raw):
    items = find_message_list(raw) or []
    result = []
    for item in items:
        result.append(
            {
                "id": str(_first(item, ID_KEYS)),
                "number": clean_number(_first(item, NUMBER_KEYS)),
                "content": decode_content(str(_first(item, CONTENT_KEYS))),
                "status": device_status_to_state(item.get("status", "")),
                "raw_status": str(item.get("status", "")),
            }
        )
    return result


def _build_norm_table():
    table = {}
    pairs = [
        ("ي", "ی"), ("ى", "ی"), ("ك", "ک"),
        ("أ", "ا"), ("إ", "ا"), ("آ", "ا"),
        ("ٱ", "ا"), ("ة", "ه"), ("ۀ", "ه"),
    ]
    for src, dst in pairs:
        table[src] = dst
    for i in range(10):
        table[chr(0x06F0 + i)] = str(i)
        table[chr(0x0660 + i)] = str(i)
    return table


_NORM_TABLE = _build_norm_table()
_NORM_DROP = (
    {"‌", "‍", "‎", "‏", "ـ", "﻿", "ٰ"}
    | {chr(c) for c in range(0x064B, 0x0653)}
)


def _norm_char(ch):
    if ch in _NORM_DROP:
        return ""
    if ch in _NORM_TABLE:
        return _NORM_TABLE[ch]
    return ch.lower()


def norm_map(text):
    out = []
    idx = []
    for i, ch in enumerate(text or ""):
        mapped = _norm_char(ch)
        if not mapped:
            continue
        for piece in mapped:
            out.append(piece)
            idx.append(i)
    return "".join(out), idx


def norm_fa(text):
    return norm_map(text)[0]


def match_span(content, query):
    norm, idx = norm_map(content)
    needle = norm_fa(query)
    if not needle:
        return (-1, 0)
    pos = norm.find(needle)
    if pos < 0:
        return (-1, 0)
    start = idx[pos]
    last = idx[pos + len(needle) - 1]
    return (start, last + 1 - start)


def number_tail(value):
    digits = "".join(ch for ch in str(value) if ch.isdigit())
    return digits[-9:] if len(digits) >= 9 else digits


def to_intl(number):
    n = str(number).strip().replace(" ", "").replace("-", "")
    if not n:
        return number
    if any(ch.isalpha() for ch in n):
        return number
    if n.startswith("+"):
        return n
    digits = "".join(ch for ch in n if ch.isdigit())
    if not digits:
        return number
    if digits.startswith("0098"):
        return "+" + digits[2:]
    if digits.startswith("98") and len(digits) >= 12:
        return "+" + digits
    if digits.startswith("0") and len(digits) == 11:
        return "+98" + digits[1:]
    return number
