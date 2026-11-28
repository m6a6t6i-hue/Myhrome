# Komponenty zewnętrzne

Oryginalny kod Myhrome jest na licencji MIT. To nie zmienia licencji poniższych projektów.

| Komponent | Licencja / informacje | Źródła |
| --- | --- | --- |
| Electron 45.5.0 | MIT i licencje Chromium; teksty dołączone do runtime | https://github.com/electron/electron/tree/v45.5.0 |
| Chromium i zależności runtime | Zestaw licencji w `LICENSES.chromium.html` | https://www.chromium.org/chromium-projects/ |
| Ghostery adblocker 2.20.3 | MPL-2.0; pliki LICENSE pozostają w node_modules | https://github.com/ghostery/adblocker |
| EasyList / EasyPrivacy | Licencje podane w nagłówkach dołączonych list; GPL-3.0 / CC BY-SA zgodnie z projektem | https://easylist.to/ |
| GeckoView 161 | MPL-2.0 i licencje zależności Mozilla | https://archive.mozilla.org/pub/firefox/releases/161.0/source/ |
| FFmpeg n9.0.2-982-g836df4e858 | LGPL-3.0, build współdzielony; pliki LGPL/GPL dołączone | https://github.com/FFmpeg/FFmpeg/tree/836df4e858 |
| FFmpeg Build Scripts | Wersje/konfiguracja zależności i instrukcje budowania | https://github.com/FFmpeg-Builds/FFmpeg-Builds |
| ResEdit | MIT, narzędzie budowania, poza runtime | https://github.com/jet2jet/resedit-js |

W paczce źródeł jest archiwum źródłowe FFmpeg dla wskazanego commitu. Współdzielone DLL FFmpeg pozostają wymienne w `resources/bin`; Myhrome nie narzuca dodatkowego ograniczenia ich modyfikacji lub debugowania dozwolonego przez LGPL. Informacje o zależnościach FFmpeg i ich źródłach zawierają receptury projektu FFmpeg Build Scripts. Oficjalne źródła GeckoView są dostępne przez archiwum Mozilla dla wskazanej wersji.

Pierwotny kod pulpitu rozwinięto z dostarczonego wcześniej projektu Unveil 0.1; zachowano informację o autorstwie w pliku LICENSE. Logo jest osobnym zasobem marki Myhrome.

| Dodatkowy komponent | Licencja | Źródła |
| --- | --- | --- |
| Polish Ads Filters, MajkiIT i współautorzy | CC BY-NC-SA 4.0; nagłówki obu list zachowane. Filtry i ich skompilowana postać zachowują te warunki; nie są objęte MIT kodu aplikacji. | https://github.com/MajkiIT/polish-ads-filter |
| @electron/asar, narzędzie pakowania | MIT, poza runtime | https://github.com/electron/asar |
| esbuild, narzędzie budowania | MIT, poza runtime | https://github.com/evanw/esbuild |

Od 0.3.0 Android nie zawiera już plików uBlock Origin (rozszerzenie było odinstalowywane i nieużywane). Myhrome Shield na obu platformach korzysta z Ghostery adblocker (MPL-2.0). Kod źródłowy jest w katalogu `shared`. Pliki `engine-ads.bin` i `engine-annoyances.bin` są skompilowanymi, niezmienionymi logicznie listami wymienionymi niżej (pełne teksty list w `desktop/assets/lists`). Nie dodano reguł obchodzenia DRM.

| Składnik 0.3.0 | Licencja | Źródła |
| --- | --- | --- |
| DuckDuckGo autoconsent 18.14.0 (reguły zgód cookies) | MPL-2.0 | https://github.com/duckduckgo/autoconsent |
| Filtry uBlock Origin (filters, badware, privacy, quick-fixes, unbreak, resource-abuse, annoyances) i zasoby scriptletów | GPL-3.0 | https://github.com/uBlockOrigin/uAssets |
| Fanboy's Annoyance List (z EasyList Cookie) | GPL-3.0 / CC BY-SA 3.0 | https://easylist.to/ |
| Peter Lowe's Ad and tracking server list | warunki autora | https://pgl.yoyo.org/adservers/ |
| Polskie Filtry RODO-Ciasteczkowe, MajkiIT | CC BY-NC-SA 4.0 | https://github.com/MajkiIT/polish-ads-filter |
| Polskie Filtry Elementów Irytujących, PolishFiltersTeam | CC BY-NC-SA 4.0 (wg repozytorium) | https://github.com/PolishFiltersTeam/PolishAnnoyanceFilters |
| yt-dlp (Windows, `resources/bin/yt-dlp.exe`, aktualizowany w profilu użytkownika) | Unlicense; plik exe zawiera Python i zależności na ich licencjach | https://github.com/yt-dlp/yt-dlp |
| Deno (Windows, pobierany jednorazowo tylko gdy YouTube go wymaga) | MIT | https://github.com/denoland/deno |
