# وضعیت پروژهٔ Ebrahim Mousavi

| بخش                     | وضعیت                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| شاخهٔ توسعه و Production | `main`                                                                                      |
| سایت فعلی               | GitHub Actions از `main`، نشانی `https://ebimsv.github.io/`                                 |
| فازهای ۱ تا ۶           | معماری Astro و طراحی، پورتفولیو، نویسندگی، تماس و آماده‌سازی نسخهٔ قابل انتشار تکمیل شده‌اند |
| فاز ۷A                  | آماده‌سازی محلی Nginx و انتشار Artifact در `dbea3e7`، بدون فعال‌سازی                        |
| فاز ۸                   | ابزار مهاجرت خصوصی Medium در `60c61bc`، بدون انتقال مقالهٔ واقعی                             |
| فاز ۹                   | EBIMSV Studio و ممیزی نهایی در `6565c17`                                                    |
| انتشار GitHub Pages     | نسخهٔ Astro منتشر شده است. `feature/astro-redesign` و Tag پشتیبان محفوظ‌اند.                 |
| انتقال آینده به VPS     | بعد از خرید `ebimsv.com` و تأیید مالک                                                       |

انتشار نخست نسخهٔ Astro روی `6512b8671ec6c2b5c394e74b2be471d0f1d40afc` انجام شد. انتشار بعدی روی Push شاخهٔ `main` از همان گیت کیفیت و خروجی `dist-release/` استفاده می‌کند. [اجرای موفق انتشار نخست](https://github.com/Ebimsv/ebimsv.github.io/actions/runs/49759982336)

معماری محصول Astro SSG با TypeScript، محتوای Markdown، RSS، Sitemap، JSON-LD و Pagefind است. Studio روی Node و loopback اجرا می‌شود و فایل‌های خصوصی را بیرون از Git نگه می‌دارد. انتشار آینده فقط `dist-release/` را روی VPS می‌برد. سورس بعد از تأیید به مقصد خصوصی GitHub منتقل می‌شود. برنامهٔ فعلی به GitHub Pro وابسته نیست.

برای وضعیت Git در گفت‌وگوی بعد از `git status --short --branch` و `git log -5 --oneline` استفاده کنید. برای نتیجهٔ ممیزی و محدودیت‌ها به [گزارش فاز ۹](docs/phase-9-audit.md) و برای ترتیب ادامه به [HANDOFF.md](HANDOFF.md) رجوع کنید.
