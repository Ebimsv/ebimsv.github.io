# محافظ انتشار و برنامهٔ بازگشت

سایت فعال روی GitHub Pages و منبع انتشار آن GitHub Actions است. گردش `deploy-pages.yml` پس از Push روی `main`، و نیز با اجرای دستی مجاز، گیت کیفیت را اجرا می‌کند و فقط `dist-release/` را منتشر می‌کند. قالب VPS غیرفعال است. برای انتقال آینده [راهنمای VPS](vps-deployment.md) و [ترتیب ۷B](private-repository-migration.md) را ببینید.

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

## انتشار از GitHub Actions

1. تأیید محتوای عمومی و نامزد دست‌نخورده را روی SHA مشخص ثبت کنید. `SITE_URL` در Workflow Pages همان دامنهٔ فعلی است.
2. Workflow انتشار در `main` نصب lockfile، TypeScript، lint، قالب‌بندی، آزمون واحد، Build پیش‌نمایش و آزمون Artifact را اجرا می‌کند. سپس Build انتشار را می‌سازد و فقط آن را تحویل GitHub Pages می‌دهد.
3. پس از موفقیت، صفحات اصلی، هر دو رزومه، ۱۵ fragment، HTTPS، canonical، robots، Sitemap، RSS و پاسخ واقعی ۴۰۴ را بررسی کنید. وضعیت Deployment و SHA را از GitHub Actions ثبت کنید.
4. برای اجرای مجدد یک نسخهٔ مجاز، Workflow را به صورت دستی روی `main` اجرا کنید. اعمال تغییر روی نام و visibility مخزن، دامنه و VPS تصمیم جداگانهٔ مالک است.

نسخهٔ پیش از Astro با Tag `backup/pages-pre-astro-2026-12-16` مشخص است. برای اولین ادغام، منبع Pages ابتدا از `main:/` به GitHub Actions تغییر کرد. [راهنمای منبع GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## بازگشت

برای بازگشت به یک نسخهٔ سالم Astro، تغییر معیوب را با commit برگشت روی `main` برگردانید و اجازه دهید همان گیت کیفیت دوباره Artifact را منتشر کند. برای بازگشت کامل به نسخهٔ پیش از Astro، ابتدا درخت استاتیک `main` را با Tag پشتیبان تطبیق دهید و فقط بعد از آن در صورت تأیید مالک منبع Pages را به حالت شاخهٔ قدیمی برگردانید. بازگرداندن زودهنگام منبع شاخه روی درخت Astro می‌تواند سورس را به‌جای Artifact منتشر کند. پس از بازگشت، SHA، وضعیت HTTP، رزومه‌ها و چند مسیر قدیمی را دوباره بررسی کنید.

## اتصال دامنه در آینده

پس از خرید و تأیید مالکیت، از همان مسیرهای سایت و همان workflow استفاده کنید. مقدار `SITE_URL` خروجی را فقط برای مسیر انتشار جدید و پس از تأیید دامنه تغییر دهید. Analytics، فرم مدیریت‌شده و ایمیل دامنه تصمیم‌های مستقل‌اند. ترتیب تأیید دامنه، DNS، HTTPS، ریدایرکت دامنهٔ قبلی، canonical و ارائهٔ Sitemap در منابع زیر مستند شده است. [راهنمای عملیاتی دامنهٔ پروژه](contact-and-domain.md) · [GitHub Pages و دامنهٔ اختصاصی](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)
