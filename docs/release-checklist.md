# محافظ انتشار و برنامهٔ بازگشت

این سند مرجع مسیر قدیمی GitHub Pages است. معماری تأییدشدهٔ جدید از [راهنمای VPS](vps-deployment.md)، [دامنه](vps-domain-setup.md) و [ترتیب ۷B](private-repository-migration.md) پیروی می‌کند. شاخهٔ توسعه فقط Workflow بررسی را اجرا می‌کند و قالب‌های انتشار غیرفعال‌اند.

## نسخهٔ نامزد انتشار

نسخهٔ package فعلاً `0.2.0` است. هویت نامزد با SHA کامل Commit، نشانی `SITE_URL` و checksumهای Artifact تعیین می‌شود. تغییرات فاز ۶ شامل robots و sitemap وابسته به محیط، JSON-LD، کارت اشتراک، 404، اطلاعیهٔ کوتاه حریم خصوصی، اصلاحات دسترس‌پذیری نوشتار و اعتبارسنجی Artifact است.

```sh
nvm use
npm ci
npm run format:check
npm run check
npm run lint
npm test
npm run build
npm run test:build
npm run build:release
python3 -m http.server 4322 --bind 127.0.0.1 --directory dist-release
```

Build اول `dist/` را به‌صورت پیش‌نمایش می‌سازد. مرحلهٔ صریح انتشار `dist-release/` را تولید و اعتبارسنجی می‌کند. HTTP server نمونه برای مرور فایل‌هاست. نحوهٔ پاسخ واقعی ۴۰۴ را روی GitHub Pages بعد از انتشار بررسی کنید. تنظیم پیش‌فرض دامنهٔ فعلی است. تنظیم `SITE_URL` فقط در فرایند Build خوانده می‌شود. [راهنمای SEO](seo.md)

## آمادگی پیش از تغییر Pages

1. با مالک متن عمومی، PDFها، وضعیت حرفه‌ای و عنوان‌ها را مرور کنید. تصمیم انتشار و پنجرهٔ تغییر را ثبت کنید.
2. SHA و وضعیت راه‌اندازی فعلی Pages، شاخه و پوشهٔ منبع، آخرین اجرای موفق، وضعیت دامنه و HTTPS و checksum مسیرهای عمومی را ثبت کنید. نسخهٔ bare/static فعلی را در یک بستهٔ قابل بازگردانی نگه دارید. پس از تأیید، Backup Tag از SHA واقعی منتشرشده بسازید و یک مسیر بازگشت برای حالت انتظار GitHub Actions آماده کنید.
3. PR تغییرات طراحی را از `feature/astro-redesign` به `main` ایجاد کنید. CI، بازبینی محتوا، RC ساخته‌شده از Commit نامزد و تطبیق شاخهٔ مقصد الزامی‌اند. برای بازگشت روشن، merge commit توصیه می‌شود. اگر `main` تغییر کرده، Merge را دوباره در checkout ایزوله تمرین و نتیجه را روی درخت ادغام آزمون کنید.
4. مطمئن شوید workflow انتشارِ آماده در ابتدا دستی است و شرط اجرای `main`، قفل هم‌زمانی `pages`، محیط `github-pages`، build read-only و مجوزهای `pages: write` و `id-token: write` فقط در مرحلهٔ deploy را دارد. Build با `.nvmrc`، نصب `npm ci`، تست و Artifact استاتیک انجام می‌شود. [GitHub Pages و Workflow سفارشی](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Astro روی GitHub Pages](https://docs.astro.build/en/guides/deploy/github/)

## ترتیب برش برای دامنهٔ فعلی

1. پیش از ادغام سورس Astro، publishing source را در زمان تأییدشده از **Deploy from a branch** به **GitHub Actions** تغییر دهید و آن را از روی تنظیمات تأیید کنید. تا زمانی که منبع روی شاخه و پوشهٔ قدیمی است، سورس Astro را وارد شاخهٔ انتشار نکنید. نسخهٔ فعال و امکان بازگشت را بعد از تغییر منبع دوباره بررسی کنید. در صورت اختلال پیش از ادغام، منبع ثبت‌شدهٔ قبلی را امانت‌دارانه برگردانید.
2. PR تأییدشده را ادغام کنید. یا هم‌زمان با PR بازبینی‌شدهٔ انتشار، یا بلافاصله پس از ادغام در تغییر کنترل‌شدهٔ جداگانه، قالب را به `deploy-pages.yml` تغییر نام دهید. Trigger باید `workflow_dispatch` باقی بماند. وجود فایل به‌تنهایی انتشار را آغاز نمی‌کند. دامنهٔ GitHub Pages فعلی را برای نسخهٔ اولیه حفظ کنید.
3. روی SHA مشخص `main`، workflow دستی را آغاز کنید. Artifact باید `dist-release/` با canonical فعلی، sitemap، RSS، JSON-LD و 404 باشد. اطلاعات ارسال فرم یا متغیر سرویس آنلاین به انتشار وارد نشود.
4. پس از نتیجهٔ موفق، Home، About، Projects و دو نمونه، Research، Teaching، Writing، Contact و CV را باز کنید. پیوند هر دو رزومه و SHA، ۱۵ fragment، HTTPS، canonical، متادیتای اشتراک، robots و sitemap و RSS را بررسی کنید. یک URL نامعتبر باید محتوای ۴۰۴ و کد HTTP ۴۰۴ داشته باشد. پیش‌نمایش‌های خصوصی در Artifact نباشند و لینک ایمیل باز شود. CI و SHA انتشار و Artifact را در گزارش ذخیره کنید.

[تغییر publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [صفحهٔ ۴۰۴](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site)

## بازگشت

اگر تا قبل از Merge اشکال رخ داد، تغییر منبع را به وضعیت ضبط‌شده برگردانید. اگر نسخهٔ جدید منتشر شده، اول تصمیم بگیرید بازگشت به Artifact قبلی از همان workflow سازگار ممکن است یا نه. برای بازگشت هم‌زمان سورس و انتشاری که از ریشهٔ شاخه تغذیه می‌کرد، merge را با PR برگشت دهید و درخت `main` را با Backup Tag تطبیق دهید. فقط وقتی فایل‌های استاتیک قبلی در شاخه و پوشهٔ ثبت‌شده احراز شدند، publishing source را به وضعیت legacy برگردانید. برگرداندن زودهنگام publishing source روی درخت Astro خطر انتشار سورس دارد. اگر شاخهٔ دیگری برای راه‌اندازی موقت از Backup استفاده می‌شود، ایجاد آن جداگانه باید تأیید شود. تنظیم قبلی دامنه و HTTPS را فقط در صورت تغییر برگردانید. سپس HTTP، SHA و آزمون‌های دود را تکرار کنید. از Force Push برای این بازگشت استفاده نکنید.

## اتصال دامنه در آینده

پس از خرید و تأیید مالکیت، از همان مسیرهای سایت و همان workflow استفاده کنید. متغیر repository به نام `SITE_URL` را فقط برای انتشار مورد تأیید به نشانی جدید تغییر دهید. Analytics، فرم مدیریت‌شده و ایمیل دامنه تصمیم‌های مستقل‌اند. ترتیب تأیید دامنه، DNS، HTTPS، ریدایرکت دامنهٔ قبلی، canonical و ارائهٔ Sitemap در منابع زیر مستند شده است. [راهنمای عملیاتی دامنهٔ پروژه](contact-and-domain.md) · [GitHub Pages و دامنهٔ اختصاصی](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)
