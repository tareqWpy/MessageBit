<h1 align="center">MessageBit 📩</h1>
<h3 align="center">نرم افزار دسکتاپ ویندوز که API خام پیامک مودم Neterbit NWR-945X را به یک کلاینت پیام رسان به سبک تلگرام تبدیل می کند.</h3>

<p align="center">文A Language: <a href="README.md">English</a></p>

<p align="center" style="display:flex; gap:16px; justify-content:center; align-items:center">
<a href="https://www.python.org/" target="_blank"><img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/python/python-original-wordmark.svg" alt="Python" width="80px" height="80px"/></a>
<a href="https://fastapi.tiangolo.com/" target="_blank"><img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/fastapi/fastapi-original-wordmark.svg" alt="FastAPI" width="80px" height="80px"/></a>
<a href="https://www.sqlite.org/" target="_blank"><img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/sqlite/sqlite-original-wordmark.svg" alt="SQLite" width="80px" height="80px"/></a>
<a href="https://developer.mozilla.org/docs/Web/JavaScript" target="_blank"><img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/javascript/javascript-original.svg" alt="JavaScript" width="70px" height="70px"/></a>
</p>

## فهرست

- [فهرست](#فهرست)
- [ویژگی ها](#ویژگی-ها)
- [دریافت پروژه](#دریافت-پروژه)
- [ساخت](#ساخت)
- [اجرا از سورس](#اجرا-از-سورس)
- [داده ها و تنظیمات](#داده-ها-و-تنظیمات)
- [امنیت](#امنیت)
- [تست](#تست)
- [لایسنس](#لایسنس)
- [باگ یا نظر](#باگ-یا-نظر)

این برنامه دو مشکل ابزار داخلی مودم را حل می کند: سقف ۱۰۰ پیامیِ حافظه (پیام ها در یک آرشیو محلی نگه داشته می شوند)، و نمای تک پیامیِ دستگاه؛ به جای اینکه هر پیام جدا دیده شود، همه پیام های هر مخاطب یا شخص در یک صفحه گفتگوی واحد کنار هم نمایش داده می شوند.

## ویژگی ها

- 💬 **گفتگوهای گروه بندی شده** با آواتار سفارشی (پس زمینه تک رنگ یا گرادیان، بوردر، میموجی سه بعدی، یا عکس کراپ شده)، شمارنده خوانده نشده و تاریخ شمسی.
- 🔍 **جستجوی سراسری تمام متن** (FTS5) با نرمال سازی فارسی، به علاوه جستجوی درون چت.
- 📁 **پوشه ها و تب ها**، سنجاق / بی صدا / مسدود، و خوانده شدن پیام به پیام.
- 🌍 **دوزبانه فارسی و انگلیسی** با سوییچ آنی و پشتیبانی RTL/LTR.
- 🔔 **نوتیفیکیشن سفارشی به سبک تلگرام** در گوشه صفحه (toast ویندوز به عنوان جایگزین).
- 📋 **کپی از پیام ها**: انتخاب هر بخش از متن پیام (مثل رمز) یا کپی کل پیام با کلیک راست.
- 📇 **افزودن مخاطبین از Google Contacts** (خروجی CSV یا vCard): فقط شماره های جدید اضافه می شوند و مخاطبین قبلی تغییر نمی کنند.
- 🔄 **کنترل بررسی پیام**: بررسی فوری، فقط دستی، هوشمند، یا بازه ثابت از هر ثانیه تا هر دقیقه.
- 🎨 **تم روشن و تاریک** هماهنگ با سیستم، انتخاب رنگ تاکیدی و عکس پس زمینه چت.
- 🛎️ **آیکن system tray**، اجرای تک نمونه ای، و poller پس زمینه با backoff تطبیقی.

## دریافت پروژه

کلون کردن ریپازیتوری:

```bash
git clone https://github.com/tareqWpy/messagebit.git
```

## ساخت

تنها پیش نیاز، **Python 3.11+** است. فایل `build.bat` خودش [uv](https://docs.astral.sh/uv/) را با `pip` نصب می کند و سپس با uv محیط را می سازد و build می گیرد — بدون هیچ مرحله دستیِ نصب وابستگی و بدون نیاز به اضافه کردن چیزی به `PATH`.

فقط با همین یک دستور، یک فایل اجراییِ تکی ساخته می شود (در PowerShell اول `.\` بگذار):

```bat
build.bat
```

خروجی `dist\MessageBit.exe` است و نسخه را از `version.py` می خواند. آرگومان های اختیاری، حالت و نسخه را تغییر می دهند:

```bat
build.bat onedir 1.8.0
```

خروجی ها:

```text
onefile  ->  dist\MessageBit.exe
onedir   ->  dist\MessageBit\MessageBit.exe
```

## اجرا از سورس

اجرا با مودم واقعی:

```bat
run.bat
```

اجرا با مودم شبیه سازی شده، بدون هیچ دستگاهی:

```bat
set USE_MOCK=true
run.bat
```

## داده ها و تنظیمات

همه داده های کاربر در `%APPDATA%\MessageBit` ذخیره می شوند (بدون نیاز به دسترسی admin)، پس با تعویض فایل اجرایی آرشیو شما حفظ می شود:

```text
%APPDATA%\MessageBit\sms.db          پیام ها، مخاطبین، پوشه ها
%APPDATA%\MessageBit\config.json     تنظیمات و رمز مودم
%APPDATA%\MessageBit\avatars\        عکس هر مخاطب
%APPDATA%\MessageBit\background.img   عکس پس زمینه چت
```

تنظیمات از `config.json` یا متغیرهای محیطی خوانده می شوند (نمونه در `.env.example`). گزینه های مهم: `language`، `poll_mode` (`adaptive`، `fixed`، `manual`)، `poll_interval`، `auto_delete`، `keep_on_device`، `use_mock`.

## امنیت

- سرور فقط روی `127.0.0.1` گوش می دهد و از شبکه در دسترس نیست.
- هر بار اجرا یک توکن تصادفی ساخته می شود و همه درخواست های `/api` بدون آن رد می شوند (محافظت در برابر CSRF و DNS-rebinding).
- هدرهای Host و Origin بررسی و درخواست های غیرمحلی رد می شوند.
- مستندات خودکار (`/docs`, `/openapi.json`) غیرفعال است و محتوای پیام ها در لاگ نوشته نمی شود.
- مودم را روی وای فای امن نگه دار و هرگز به اینترنت expose نکن؛ فریمور دستگاه از سمت خودش ناامن است و خارج از کنترل این برنامه است.

## تست

```bat
python -m uv run pytest tests/
```

۱۲۱ تست، لایه های پروتکل، ذخیره سازی و FastAPI را پوشش می دهند.

## لایسنس

منتشر شده تحت لایسنس MIT — استفاده آزاد است به شرط نگه داشتن نوتیس کپی رایت و لایسنس. جزئیات در فایل [LICENSE](LICENSE).

## باگ یا نظر

اگر به باگی برخوردی یا درخواستی برای این ریپو داشتی، خوشحال می شوم issue باز کنی! 😊
