# تحویل و ادامهٔ پروژه

## بازیابی در گفت‌وگوی جدید

- [وضعیت پروژه](PROJECT_STATUS.md) و [AGENTS.md](AGENTS.md) را بخوانید و شاخه، commit و تغییرات محلی را با Git بررسی کنید.
- نقطهٔ شروع توسعه `main` است. GitHub Pages از GitHub Actions و Artifact تأییدشدهٔ `dist-release/` استفاده می‌کند. شاخهٔ `feature/astro-redesign` پشتیبان توسعه و Tag `backup/pages-pre-astro-2026-12-16` پشتیبان Production پیش از Astro است.
- [راهنمای روزمرهٔ فارسی](docs/studio-fa.md) مسیر نویسندگی، ویرایش، انتقال Medium و استفاده از Studio را توضیح می‌دهد. [گزارش ممیزی](docs/phase-9-audit.md) شواهد و موارد باز را ثبت می‌کند.

## انتشار روزمرهٔ مقاله

1. از آخرین `main` شروع کنید. Draft را در **EBIMSV Studio** یا با `npm run post:new` در Workspace خصوصی بسازید. متن، فراداده و تصاویر را ویرایش کنید.
2. از **Save and validate** و **Save and preview** یا دستورهای `post:validate` و `post:preview` استفاده کنید. فقط پس از تأیید متن و حق انتشار رسانه، پیش‌نمایش آماده‌سازی را با `npm run post:publish -- <slug> --dry-run` بررسی کنید و با `--confirm` تکرار کنید. اگر مطلب به مجموعهٔ تازه‌ای وابسته است، ابتدا مجموعه را با `series:publish` آماده کنید.
3. فقط بسته‌های عمومی تأییدشده را stage کنید و گیت کیفیت و Build را اجرا کنید. پس از بازبینی، تغییر تأییدشده را به `main` وارد کنید. انتشار خودکار پس از موفقیت آزمون‌ها انجام می‌شود. صفحهٔ مقاله، Canonical، RSS و در صورت واجد شرایط بودن Sitemap و جست‌وجو را بررسی کنید.
4. برای ویرایش مقالهٔ منتشرشده، فایل Markdown عمومی را تغییر دهید، شناسه و slug را حفظ کنید و `updatedAt` را ثبت کنید. برای بایگانی از `npm run post:archive -- <slug> --dry-run` و سپس تأیید استفاده کنید.

[راهنمای نویسندگی و CLI](docs/authoring-guide.md) · [گیت انتشار و بازگشت](docs/release-checklist.md)

## پس از خرید دامنه و تأیید مالک

- مالکیت `ebimsv.com` و دسترسی DNS را تأیید کنید. پیش از تغییر، وضعیت سایت فعلی، Git refs و مسیر بازگشت را ثبت کنید.
- با مجوز جداگانه، وضعیت VPS موجود و Nginx، دسترسی محدود SSH، آماده‌سازی TLS و روش Direct یا Proxy را طبق راهنمای VPS بررسی کنید.
- از commit تأییدشده با `SITE_URL=https://ebimsv.com/ npm run build:release` خروجی بگیرید. checksum بسته و آزمایش CSP را ثبت کنید. تنها Artifact استاتیک برای VPS در نظر گرفته شده است.
- نخستین انتشار را طبق runbook اجرا کنید و آمادگی بازگشت را بررسی کنید. HTTPS، پاسخ ۴۰۴، ریدایرکت www، canonical، sitemap، RSS، مسیرهای قدیمی و هر دو رزومه را بررسی کنید. سایت قدیمی تا تأیید جایگزین در دسترس بماند.
- پس از تأیید سرویس جایگزین، انتقال سورس به مقصد خصوصی و در صورت تأیید، تغییر نام مخزن و راه‌اندازی گردش انتشار را طبق ترتیب فاز ۷B انجام دهید.
- انتشار نخستین مقاله، تنظیم canonical در Medium، فعال‌سازی فرم آنلاین یا Analytics و بررسی Search Console تصمیم‌های مستقل مالک‌اند.

[راهنمای VPS](docs/vps-deployment.md) · [دامنه و TLS](docs/vps-domain-setup.md) · [ترتیب فاز ۷B](docs/private-repository-migration.md)
