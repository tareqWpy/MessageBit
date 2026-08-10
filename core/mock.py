import time

from .protocol import to_ucs2_hex, normalize_received, normalize_sent


class MockModem:
    def __init__(self, *args, **kwargs):
        self._inbox = [
            {"index": "LRCV1", "from": to_ucs2_hex("+989121234567"), "subject": to_ucs2_hex("سلام وقت بخیر"), "received": "26,08,08,10,15,00,+3"},
            {"index": "LRCV2", "from": to_ucs2_hex("+989351112233"), "subject": to_ucs2_hex("کد تایید شما: 4821"), "received": "26,08,08,10,16,30,+3"},
            {"index": "LRCV3", "from": to_ucs2_hex("irancell"), "subject": to_ucs2_hex("اینترنت شما فعال شد"), "received": "26,08,08,10,18,05,+3"},
        ]
        self._outbox = []
        self._counter = 3
        self._out_counter = 0
        self.sent = []
        self.deleted = []

    def fetch_received_raw(self, page=1, per_page=100):
        return {"message_list": list(self._inbox), "sms_nv_rev_num": str(len(self._inbox))}

    def fetch_received(self, page=1, per_page=100):
        return normalize_received(self.fetch_received_raw(page, per_page))

    def discover_sent(self):
        return "GET_SENT_SMS_LOCAL", {"message_list": list(reversed(self._outbox))}

    def fetch_sent(self):
        return normalize_sent({"message_list": list(reversed(self._outbox))})

    def drain_sent(self):
        ids = [m["index"] for m in self._outbox]
        if not ids:
            return 0
        self.delete(ids)
        return len(ids)

    def send(self, number, text, tz_offset="+3.5"):
        self.sent.append({"number": number, "text": text})
        self._out_counter += 1
        self._outbox.append(
            {
                "index": "LSNT{}".format(self._out_counter),
                "from": to_ucs2_hex(number),
                "subject": to_ucs2_hex(text),
                "received": time.strftime("%y,%m,%d,%H,%M,%S") + ",+3",
                "status": "1",
            }
        )
        return True, {"sms_cmd": "4", "sms_cmd_status_result": "3"}

    def delete(self, ids, mem_store="1", tags="1"):
        self.deleted.extend(ids)
        self._inbox = [m for m in self._inbox if m["index"] not in ids]
        self._outbox = [m for m in self._outbox if m["index"] not in ids]
        return {"result": "ok"}

    def inject(self, number, text):
        self._counter += 1
        self._inbox.append(
            {
                "index": "LRCV{}".format(self._counter),
                "from": to_ucs2_hex(number),
                "subject": to_ucs2_hex(text),
                "received": time.strftime("%y,%m,%d,%H,%M,%S") + ",+3",
            }
        )
