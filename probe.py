import json
import sys

import config as appconfig
from core.protocol import Modem, normalize_received


def dump(title, raw):
    print("\n=== {} ===".format(title))
    print(json.dumps(raw, ensure_ascii=False, indent=2))


def main():
    cfg = appconfig.load()
    modem = Modem(cfg["modem_ip"], cfg["modem_user"], cfg["modem_pass"])

    rcv = modem.fetch_received_raw(page=1, per_page=100)
    dump("RAW GET_RCV_SMS_LOCAL", rcv)
    dump("NORMALIZED RECEIVED", normalize_received(rcv))

    flag, data = modem.discover_sent()
    if flag:
        print("\n=== SENT FLAG DISCOVERED: {} ===".format(flag))
        print(json.dumps(data, ensure_ascii=False, indent=2))
    else:
        print("\nno working sent-box flag found among candidates")

    if len(sys.argv) > 1 and sys.argv[1] == "deloutbox":
        items = modem.fetch_sent()
        print("\noutbox before:", len(items))
        ids = [i["id"] for i in items if i["id"]]
        if ids:
            print("deleting:", ids)
            print(json.dumps(modem.delete(ids, mem_store="1"), ensure_ascii=False))
        after = modem.fetch_sent()
        print("outbox after:", len(after))
        if len(after) == len(items) and items:
            print("WARNING: deletion did not reduce outbox; wrong mem_store or flag")
        return

    if len(sys.argv) > 2 and sys.argv[1] == "send":
        number = sys.argv[2]
        text = sys.argv[3] if len(sys.argv) > 3 else "تست ارسال"
        dump("SEND RESULT", modem.send(number, text, cfg["tz_offset"]))

    if len(sys.argv) > 2 and sys.argv[1] == "sendlong":
        number = sys.argv[2]
        text = (
            "این یک پیام آزمایشی طولانی است برای بررسی اینکه آیا مودم پیام بلندتر از هفتاد "
            "نویسه را به‌درستی به چند بخش تقسیم و به‌صورت یک پیام کامل به گیرنده تحویل می‌دهد یا خیر. "
            "لطفاً بعد از دریافت بررسی کنید که متن کامل و یکپارچه رسیده باشد."
        )
        print("\nlength: {} chars".format(len(text)))
        dump("SEND LONG RESULT", modem.send(number, text, cfg["tz_offset"]))


if __name__ == "__main__":
    main()
