# سند Handoff — MessageBit (نرم‌افزار پیامک مودم Neterbit NWR-945X)

این سند وضعیت فعلی پروژه را کامل توصیف می‌کند تا در یک چت تازه بتوان سریع ادامه داد. نسخه‌ی فعلی کد: **1.6.1** (نوتیفیکیشن سفارشی از این نسخه به بعد اضافه شده؛ build بعدی پیشنهادی **1.7.0**). تمرکز بعدی: **بازآرایی/ریفکتور کل کد** (clean-code، design pattern، performance، انتقال globalها به جای مناسب) — بخش ۱۱ را ببین. کار **نوتیفیکیشن کامل شده** (بخش ۹).

نام داخلی/پکیج: `messagebit`. نام محصول و پوشه‌ی داده: `MessageBit`. اسم قدیمی `mifi-sms` کاملاً حذف شده (فقط یک مسیر legacy برای مهاجرت پوشه‌ی داده باقی مانده).

---

## ۱. هدف

نرم‌افزار دسکتاپ ویندوز برای خواندن، آرشیو، ارسال و مدیریت پیامکِ سیم‌کارتِ داخل مودم Neterbit NWR-945X. شماره همان شماره‌ی کاری کاربر است و مشتری‌ها به آن پیام می‌دهند. دو مشکلی که حل می‌شود: سقف ۱۰۰ پیامِ حافظه‌ی مودم، و رابط ضعیفِ بدون مخاطب. مودم تماس صوتی ندارد؛ فقط داده و پیامک.

---

## ۲. دستگاه و پروتکل (خلاصه‌ی تأییدشده)

مودم جیبی MiFi با IP پیش‌فرض `192.168.1.1`، پایه‌ی FiberHome/Qualcomm، oelinux. همه‌ی عملیات پیامک از یک endpoint می‌گذرد:

```
POST http://192.168.1.1/xml_action.cgi?method=post&module=duster&file=json_message_set{ms}
```

- `{ms}=Date.now()` فقط برای دور زدن کش. نام واقعی فایل `json_message_set`.
- هدر `Content-Type: application/x-www-form-urlencoded; charset=UTF-8` ولی بدنه رشته‌ی JSON خام است (تناقض عمدی، باید رعایت شود).
- نوع عملیات با فیلد `message_flag` تعیین می‌شود، نه URL.
- POSTها احراز هویت Digest دارند (`admin`/`Highwmg`).
- خواندن دریافتی: `{"message_flag":"GET_RCV_SMS_LOCAL","page_number":1,"data_per_page":"100"}`
- ارسال: `SEND_SMS` با `sms_cmd=4`, `contacts="09...,"`, `content=<UCS2-HEX>`, `encode_type=UNICODE`, `sms_time="YY,M,D,H,Min,S,+3.5"`.
- حذف: `DELETE_SMS` با `sms_cmd=6`, `delete_message_id="LRCV1,LRCV2,,"`.
- کدگذاری فارسی: `text.encode("utf-16-be").hex()`. سقف حافظه: دریافتی ۱۰۰، ارسالی ۵۰، SIM ۱۵.

نکته‌ی میدانی مهم: مودم شناسه‌ی پیام (مثل `LRCV#`) را بعد از حذف دوباره استفاده می‌کند؛ به همین دلیل dedupe بر پایه‌ی هشِ `number|content|ts` است، نه ایندکس دستگاه. وضعیت تحویل واقعی هنوز پیدا نشده (status صندوق ارسالی برای گیرنده‌ی روشن و خاموش هر دو `3` بود)، پس فعلاً فقط ✓ «ارسال به شبکه» تضمین‌شده است (`DELIVERED_CODES`/`FAILED_CODES` در `core/protocol.py` خالی‌اند).

جزئیات کامل پروتکل و تجربیات میدانی در تاریخچه‌ی گیت و کد `core/protocol.py` و `core/mock.py` هست.

---

## ۳. معماری و ساختار فایل‌ها

سه لایه‌ی مستقل:

```
messagebit/
  version.py            APP_NAME / APP_VERSION / AUMID  (نسخه با make_version.py ست می‌شود)
  config.py             تنظیمات، DEFAULTS، مسیرهای %APPDATA%\MessageBit، مهاجرت از پوشه‌ی قدیمی mifi-sms
  app.py                نقطه‌ی ورود: سرور uvicorn (ترد) + poller + پنجره‌ی pywebview + tray + titlebar/theme بومی
  notify.py             اعلان toast ویندوز (winotify → win11toast)، ثبت AUMID، آیکن — حالا فقط fallback
  notifier.py           نوتیف سفارشی: مدیریت پنجره‌ی دوم، push با evaluate_js، هندسه‌ی گوشه‌ی راست‌پایین با DPI، NotifyApi
  probe.py              ابزار خط‌فرمان فاز صفر (dump خام مودم، تست ارسال/حذف)
  make_icons.py         ساخت icon.ico/png از assets/source.png
  make_version.py       نوشتن version.py + version_info.txt از آرگومان نسخه
  core/
    protocol.py         کلاینت پروتکل، UCS2، retry/backoff، normalize، جلالی، نرمال‌سازی فارسی + match_span (برای سرچ)
    mock.py             مودم شبیه‌سازی‌شده برای توسعه بدون دستگاه
  service/
    store.py            SQLite: پیام‌ها، مخاطبین، convmeta، پوشه‌ها، FTS5، dedupe/tombstone، سرچ
    poller.py           حلقه‌ی پس‌زمینه: fetch، drain حافظه، سینک Outbox، backoff تطبیقی، on_new
    presence.py         منطق «کاربر حاضر است؟» برای تصمیم نوتیف (attending / should_suppress)
  ui/
    server.py           همه‌ی endpointهای FastAPI + سرو قالب و استاتیک
    templates/index.html  قالب HTML رابط (RTL) — فقط __TOKEN__/__APP_NAME__/__VERSION__ سمت سرور جایگزین می‌شود
    templates/notify.html قالب toast سفارشی (CSS/JS درون‌خطی، کارت‌های گروه‌شده، window.pushNotif، گزارش ارتفاع به پایتون)
    static/style.css      استایل تم روشن/تاریک
    static/app.js         کل منطق رابط تک‌صفحه‌ای (بدون فریم‌ورک، Vanilla JS)
  tests/test_core.py    ۵۱ تست قراردادی (pytest)
  pyproject.toml + uv.lock   مدیریت وابستگی با uv (گروه dev شامل pyinstaller و pytest)
  messagebit.spec       پیکربندی PyInstaller (onedir)
  run.bat / build.bat   اجرا و ساخت با uv
```

توکن رابط از طریق یک `window.MB` درون‌خطی در `index.html` به `app.js` می‌رسد (نه جایگزینی داخل خود JS). فایل‌های استاتیک از روت `/static/{name}` سرو می‌شوند.

---

## ۴. اجرا و ساخت (uv)

مدیریت وابستگی و build کاملاً با [uv](https://docs.astral.sh/uv/) است.

```
uv run python app.py          اجرا (با مودم واقعی)
set USE_MOCK=true & uv run python app.py    اجرا با مودم شبیه‌سازی‌شده
uv run pytest tests/          تست
build.bat 1.6.1               ساخت exe (uv sync → make_version → pyinstaller)
```

خروجی: `dist\MessageBit\MessageBit.exe` (حالت onedir؛ کل پوشه باید کنار هم بماند، exe به `_internal` وابسته است). داده در `%APPDATA%\MessageBit` (بدون نیاز به admin). warningهای build درباره‌ی `pycparser.lextab/yacctab` و `tzdata` بی‌ضررند.

---

## ۵. مدل داده (SQLite در sms.db)

- `messages(id TEXT PK, direction, number, content, ts, created_at, read, status, deleted)` — id دریافتی‌ها هشِ `in:h:<sha1>`؛ ارسالی‌ها `out:<sha1>`. حذف با tombstone (`deleted=1`) تا رستاخیز نکنند.
- `contacts(number PK, name)`
- `convmeta(number PK, pinned, muted, blocked, sort_order)`
- `folders(id PK, name, sort_order, enabled)` و `folder_chats(folder_id, number)` — پوشه‌ها.
- `msg_fts` — جدول مجازی FTS5 با tokenizer=**trigram** روی متنِ نرمال‌شده (برای سرچ زیررشته‌ای فارسی). با `PRAGMA user_version=1` یک‌بار ساخته و backfill می‌شود؛ در `add_received/add_sent` سینک می‌شود.

اسکیمای جدید با `CREATE IF NOT EXISTS` + مهاجرت ستون‌ها در `_migrate` روی دیتابیس‌های قدیمی هم امن است.

---

## ۶. خلاصه‌ی ویژگی‌های ساخته‌شده (تا 1.6.1)

- **گفتگوها**: گروه‌بندی بر اساس شماره، آواتار رنگی، شمارنده‌ی خوانده‌نشده، تاریخ شمسی، سنجاق/بی‌صدا/مسدود، حذف تک‌پیام و کل گفتگو (tombstone). **خوانده‌شدن پیام‌به‌پیام**: هر پیام خوانده‌نشده که ۶۰٪ وارد دید شود جداگانه read می‌شود (IntersectionObserver در `observeUnread`/`flushRead` → `POST /api/messages/read` → `store.mark_read_ids`)؛ اسکرول به انتها هم بقیه را یک‌جا می‌بندد (`/api/conversation/read`). قرص «N پیام خوانده‌نشده» و بَج لیست هم‌زمان کم می‌شوند.
- **نوتیف سفارشی سبک تلگرام**: بخش ۹.
- **انتخاب گروهی**: انتخاب چند چت یا چند پیام (کشش‌مانند تلگرام با عبور از ردیف)، جزیره‌ی شناور اکشن.
- **سرچ سراسری** (مثل تلگرام): FTS5 trigram، نرمال‌سازی فارسی (ی/ک، نیم‌فاصله، اعراب، ارقام)، preview با بولد روی متن اصلی، صفحه‌بندی keyset + lazy load با IntersectionObserver + skeleton، پرش به همان پیام. سرچ درون‌چتی جدا هم هست.
- **فیلتر تاریخ**: تقویم بازه‌ای **جلالی/میلادی** (پورت vanilla از jalaali-js، دقیقاً منطبق با پیاده‌سازی پایتون).
- **پوشه‌ها/تب‌ها**: تب «همه» (قابل پنهان‌کردن)، آیکون «مسدودشده‌ها» در نوار بالا، پوشه‌های سفارشی به‌صورت تب فیلتر. راست‌کلیک تب → ویرایش/غیرفعال/حذف/مدیریت. مدال مدیریت پوشه‌ها (ساخت/تغییرنام/حذف/حذف‌گروهی/فعال‌غیرفعال/اولویت با درگ). افزودن چت به پوشه از منوی راست‌کلیک چت. حذف پوشه هرگز چت‌ها را حذف نمی‌کند.
- **پیام جدید**: FAB گردِ سمت راست → مدال ورقه‌ای انتخاب مخاطب + «پیام به شماره‌ی جدید» + پنل «افزودن مخاطب» با ترنزیشن.
- **تم**: روشن/تاریک با پیروی از سیستم + کلید نوار بالا، انتخاب‌گر رنگ accent (۸ رنگ Tailwind). تایتل‌بار و منوی tray ویندوز هم تابع تم می‌شوند (DWM + uxtheme SetPreferredAppMode).
- **انیمیشن‌ها**: مدال‌ها، سوییچ لیست/تب، تغییر هدر چت، ظاهر/حذف پیام، ظاهر نتایج سرچ.
- **tray + تک‌نمونه‌ای**: آیکن tray، باز کردن با maximize، تک‌instance با mutex.
- **poller**: backoff تطبیقی (فعال ~۵ث، بی‌کار پله‌پله تا ۶۰ث)، drain/سینک روی نرخ آهسته (~۳۰ث) + محافظ سقف.

---

## ۷. endpointهای مهم (ui/server.py)

`/api/status`, `/api/presence`, `/api/conversations?q=&folder=`, `/api/search?q=&after=&before=&cursor=&limit=`, `/api/thread`, `/api/send`, `/api/message(s)/delete`, `/api/messages/read` (ids → mark_read_ids)، `/api/conversation/{read,pin,mute,block,delete}`, `/api/conversations/{reorder,action}`, `/api/contact(s)`, `/api/folders*` (create/rename/delete/add/remove/enable/reorder/بالک delete/for)، `/api/settings`، `/api/theme` (تم بومی + accent)، و صفحه‌ها: `GET /` و `GET /notify`.

استاتیک‌ها (`/static/*`) با هدر `Cache-Control: no-store` و آدرس‌شان در قالب پارامتر نسخه‌ی یکتای هر اجرا دارد (`?v=__ASSETVER__` که در `render_index` جایگزین می‌شود) — برای جلوگیری از کشِ کهنه‌ی WebView در حین توسعه.

امنیت: سرور فقط روی `127.0.0.1`؛ توکن تصادفی هر اجرا؛ بررسی Host/Origin؛ docs غیرفعال؛ محتوای پیام در لاگ نمی‌رود.

---

## ۸. نکات clean-code / گیت‌هاب

کد برای انتشار عمومی آماده شده: بدون import اضافی (pyflakes تمیز)، بدون فایل زائد، `.gitignore` با LF درست + `.gitattributes`، بدون secret (رمز مودم فقط default دستگاه). دو منبع رسمی وابستگی: `pyproject.toml` + `uv.lock`. پیشنهاد باز: افزودن یک `LICENSE`.

---

## ۹. نوتیفیکیشن — نوتیف سفارشی سبک تلگرام (پیاده‌سازی‌شده)

نوتیف اصلی حالا کارتِ سفارشیِ گوشه‌ی صفحه است؛ toast ویندوز فقط fallback شده. جزئیات کامل در «پیاده‌سازی‌شده» پایین‌تر.

**زیرساخت toast ویندوز (fallback):**

- فایل `notify.py`: تابع `notify(title, message, sound=True)`. دو بک‌اند به‌ترتیب امتحان می‌شوند: `winotify` (اصلی)، بعد `win11toast`. اگر هیچ‌کدام نبود، fallback فقط یک بوق (`winsound.MessageBeep`). AUMID (`MessageBit.App`) در رجیستری ثبت می‌شود تا نام/آیکن درست در toast ویندوز بیاید. آیکن از `%APPDATA%\MessageBit\icon.png` استفاده می‌شود. فقط وقتی صدا زده می‌شود که custom در دسترس نباشد.
- منطق «کِی نوتیف بده» در `app.py → build_context → on_new(messages)` است که poller هنگام رسیدن پیام جدید صدا می‌زند. برای هر پیام:
  - `should_suppress(focused, active_number, target_number, idle_seconds, threshold, presence_age)` از `service/presence.py`: اگر کاربر همین الان حاضر است و همان چت باز است و بی‌کار نبوده، نوتیف را سرکوب می‌کند.
  - علاوه بر آن، `store.is_muted(number)` و `store.is_blocked(number)` هم سرکوب می‌کنند.
- «حضور» از سمت رابط با `/api/presence` (focused/active/last_activity) و در ویندوز با `win_probe` (فوکوس پنجره + idle سیستم با GetLastInputInfo) تشخیص داده می‌شود.
- تنظیمات مرتبط در `config.py`: `notify_sound` (پیش‌فرض true)، `idle_notify_seconds` (پیش‌فرض ۳۰ — بعد از این مدت بی‌فعالیتی حتی داخل همان چت هم نوتیف می‌دهد).

**پیاده‌سازی‌شده (نوتیف سفارشی سبک تلگرام):**

معماری: یک **پنجره‌ی دوم pywebview** بدون‌فریم، always-on-top، مخفی هنگام شروع، که صفحه‌ی `/notify` (قالب `notify.html`) را نشان می‌دهد. مستقل از پنجره‌ی اصلی است، پس حتی وقتی برنامه در tray/مینیمایز باشد هم نمایش داده می‌شود.

- **مسیر رخداد:** `poller → on_new(messages)` در `app.py`. برای هر پیام (پس از فیلترهای `should_suppress`/`is_muted`/`is_blocked`) `notifier.push(number, name, text, ts, unread)` صدا می‌شود؛ `unread` از `store.unread_count_for(number)` می‌آید. اگر custom در دسترس نبود، fallback به `notify()` (toast ویندوز). صدا فقط یک‌بار.
- **پنجره‌ی «parked» (کلید رفعِ flicker):** پنجره‌ی نوتیف از لحظه‌ی لود **نمایش‌داده‌شده ولی خارج از صفحه** پارک می‌شود (`prime()` → move به `PARK_X=-32000` سپس `show()`). چون shown است، WebView2 فریز نمی‌شود و تایمرها/rAF کار می‌کنند؛ دیگر show/hide مکرر نداریم. نوتیف = فقط move به گوشه؛ بسته‌شدن = move به پارک (`hide()`), نه واقعاً hide. `_setup`/`style_notify_window` **قبل از** `prime` اجرا می‌شود.
- **`notifier.py`:** `push` با `evaluate_js("window.pushNotif({...})")` کارت را می‌فرستد. صفحه ارتفاع/عرض CSS خود را با `pywebview.api.resize(w,h)` گزارش می‌دهد؛ `Notifier.place` گوشه را با `_corner` حساب و پنجره را resize/move می‌کند.
- **هندسه/DPI (مهم):** مدل «مختصات منطقیِ pywebview» است: اندازه با واحد **logical** داده می‌شود (بدون ضرب در scale)، و work area فیزیکیِ `SPI_GETWORKAREA` **تقسیم بر scale** می‌شود. فقط region گوشه‌های گرد با پیکسل **فیزیکی** است (`_round_corners` → `SetWindowRgn`). این نسخه روی نمایشگر مقیاس‌دار تست و درست شد.
- **taskbar auto-hide:** برای «پایین‌راست»، اگر تسک‌بار پایین و auto-hide باشد (`_taskbar_info` با `SHAppBarMessage`)، ارتفاع تسک‌بار به فاصله اضافه می‌شود تا نوتیف روی ناحیه‌ی ظاهرشدنش نیفتد. `BOTTOM_GAP=26`.
- **گروه‌بندی + شمارش خوانده‌نشده:** چند پیام از یک شماره در یک کارت («N پیام خوانده‌نشده» از `unread` سرور، نه شمارش جلسه)، آخرین متن preview، ری‌ست تایمر. منطق در JS داخل `notify.html`.
- **اکشن‌ها:** کلیک → `pywebview.api.open_chat(number)` → `Notifier.open_chat` پنجره‌ی اصلی را foreground و `window.openChatFromNotif(number)` (در `app.js`) را صدا می‌زند. دکمه‌ی ✕ فقط همان کارت. auto-dismiss طبق `notify_duration`.
- **آواتار/تم/accent:** همان `colorFor`/`initial`؛ تم و رنگ accent از `ui_state` (که با `POST /api/theme` از `applyTheme`/`applyAccent` سینک می‌شوند) در payload می‌روند، پس بَجِ شمارنده هم‌رنگِ accent کاربر است.
- **پنهان از Alt+Tab/taskbar:** `style_notify_window` روی hwnd `WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE` ست و `WS_EX_APPWINDOW` را پاک می‌کند، با `SetWindowPos(FRAMECHANGED)`، **قبل از** اولین نمایش.
- **ظاهر:** کل پنجره با رنگ پنل تم پر می‌شود و گوشه‌ها با region گرد می‌شوند (شفافیت روی ویندوز/EdgeChromium پشتیبانی نمی‌شد). `min_size=(120,1)` تا نوار تیره زیر کارت نماند.
- **تنظیمات نوتیف:** `notify_custom` (true)، `notify_duration` (۶)، `notify_position` (`top-right`/`bottom-right`) در `config.py` و مدال تنظیمات (رادیو + numrow). اشتراک همان dict کانفیگ بین سرور و Notifier → اعمال بدون restart.

**نکات باز:**

- گزارش تحویل واقعی هنوز نیست، پس نوتیفِ «تحویل شد» ممکن نیست.
- هندسه فقط روی مانیتور اصلی محاسبه می‌شود (multi-monitor تیون نشده).
- ایده‌های بعدی: دکمه‌ی Reply سریع درون کارت، صدای سفارشی.

---

## ۱۰. تست و ساخت

```
set USE_MOCK=true & uv run python app.py    اجرا با مودم شبیه‌سازی‌شده
uv run pytest tests/                          ۵۱ تست قراردادی
build.bat 1.7.0                               ساخت exe
```

نکته‌ی توسعه: چون استاتیک‌ها `no-store` و آدرس‌شان `?v=` یکتا دارند، تغییر CSS/JS در هر اجرا تازه لود می‌شود (کشِ کهنه‌ی WebView حذف شد).

---

## ۱۱. تمرکز بعدی — بازآرایی/ریفکتور کل کد

هدف: مرور و بهبود ساختار برای clean-code، best practice، design pattern، performance و refactoring؛ بدون تغییر رفتار کاربرِ نهایی. نقاط شروع پیشنهادی (نه تجویز قطعی — در چت جدید بررسی و اولویت‌بندی شود):

- **`ui/static/app.js` (~۱۴۵۰ خط، تک‌فایل، پر از global):** بزرگ‌ترین کاندید. متغیرهای عمومی (active, view, searchState, sel*, cal*, readObserver, …) پراکنده‌اند. پیشنهاد: تفکیک ماژول‌ها (conversations، thread/read، search، folders، calendar، settings، notify-bridge، presence) و کپسوله‌کردن stateها. چون بیلد فریم‌ورک ندارد و فایل تکی سرو می‌شود، باید بدون build-step هم قابل‌نگه‌داری بماند (مثلاً چند فایل استاتیک + importهای ماژول ES، یا IIFEهای جدا).
- **`app.py`:** منطق ویندوزیِ ctypes (hwnd، DPI، titlebar، taskbar، mutex، single-instance) زیاد است و کنار bootstrap قرار دارد؛ کاندید انتقال به یک ماژول `winutil`/`platform_win`. چرخه‌ی ساخت پنجره‌ها/notifier/tray هم قابل مرتب‌سازی است.
- **globalهای پایتون/تکرار:** ساختار RECT در چند جا تعریف شده (`app.py`, `notifier.py`) — یکجا کردن. ثابت‌های عددی WS_EX_*/SWP_*/DWM attr به‌صورت نام‌دار.
- **`service/store.py`:** بازبینی کوئری‌ها (مثلاً `conversations()` کل جدول را می‌خواند و در پایتون گروه می‌کند — امکان بهینه‌سازی SQL/ایندکس)، یک‌دست‌کردن الگوی `with self.lock`.
- **قرارداد لایه‌ها:** الان `on_new`/context در `app.py` منطق تصمیم نوتیف را دارد؛ بررسی انتقال به لایه‌ی service. تزریق وابستگی به‌جای دسترسی مستقیم به globalها.
- **تست‌ها:** فقط core پوشش دارد (۵۱ تست). افزودن تست برای store (read/unread/dedupe) و شاید یک لایه‌ی تست سبک برای endpointها.
- **پیشنهاد باز قبلی:** افزودن `LICENSE`.

هشدار: هر ریفکتوری باید تست‌ها را سبز نگه دارد و رفتار UI را عوض نکند؛ ترجیحاً قدم‌به‌قدم و قابل‌بازبینی.

---

## ۱۲. برای شروع چت جدید

یک چت تازه باز کن و این پیام را بفرست:

> «پروژه MessageBit. فایل `HANDOFF.md` را بخوان (Vanilla JS + FastAPI + pywebview، ساخت با uv، نسخه‌ی کد 1.6.1 و نوتیفیکیشن سفارشی کامل‌شده). می‌خواهیم یک پاس **ریفکتور/بهینگی** روی کل کد بزنیم — بخش ۱۱ سند را ببین. اول کل ساختار را بررسی کن و یک نقشه‌ی اولویت‌بندی‌شده‌ی ریفکتور بده (بدون تغییر رفتار، تست‌ها سبز بمانند)، بعد قدم‌به‌قدم پیش برو. از کجا شروع کنیم را با هم تصمیم بگیریم.»

نکته: قبل از هر تغییر، `uv run pytest tests/` را بگیر تا خط پایه سبز باشد، و بعد از هر قدم دوباره.
