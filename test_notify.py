from notify import notify, _backend, AUMID

print("backend:", _backend)
print("aumid:", AUMID)
notify("پیامک مودم", "این یک نوتیفیکیشن آزمایشی است ✅")
print("sent. اگر توست نیامد: Focus Assist را خاموش کن و اجازه‌ی اعلان را در تنظیمات ویندوز بررسی کن.")
