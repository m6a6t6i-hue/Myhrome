# Myhrome 0.3.0

Android 10+ arm64. Otwórz APK i wybierz aktualizację. Windows 10/11 x64. Rozpakuj cały ZIP, następnie uruchom Myhrome.exe.

## Bez reklam i wyskakujących okien

Dwa silniki filtrów działają od pierwszego uruchomienia, bez sieci:
- reklamy, trackery i złośliwe domeny: EasyList, EasyPrivacy, filtry uBlock Origin (z regułami skryptów, m.in. dla YouTube), Peter Lowe, polskie filtry MajkiIT,
- elementy irytujące: okna cookies, prośby o powiadomienia, newslettery, czaty, przyciski społecznościowe (uBlock Annoyances, Fanboy Annoyance z EasyList Cookie, Polskie Filtry RODO-Ciasteczkowe, Polskie Filtry Elementów Irytujących).

Po zablokowanej reklamie znika też puste miejsce: ramka, obraz i zarezerwowany pod nie kontener zwijają się. Puste sloty z napisem „REKLAMA” również. Pełnoekranowe nakładki (newsletter, „wyłącz adblocka”) są usuwane, a strona znowu się przewija. Okna `window.open` bez kliknięcia w link lub przycisk, czyli pop-up i pop-under, nie otwierają się. Strony widzą powiadomienia jako zablokowane, więc nie pytają.

## Cookies w tle

Domyślnie Myhrome akceptuje zgody bez pokazywania okna: reguły DuckDuckGo autoconsent dla kilkuset platform zgód (OneTrust, Didomi, Cookiebot, Quantcast, Sourcepoint, Usercentrics i inne), a dla nieznanych banerów rozpoznawanie polskich, angielskich i niemieckich przycisków. W panelu ochrony (tarcza) zmienisz tryb na „odrzucaj (tylko niezbędne)”. Tam też pokażesz okno cookies na wybranej stronie albo wyłączysz ochronę strony, gdy coś nie działa.

## Wideo: prawy przycisk

Prawy klik na filmie (na telefonie przytrzymanie) otwiera menu:
- Odtwórz na pełnym ekranie,
- Pobierz wideo, Pobierz sam dźwięk,
- Nagraj od tego miejsca, Nagraj od początku,
- Kopiuj adres wideo (gdy film jest zwykłym plikiem).

Shift + prawy klik pokazuje menu samej strony.

Windows: gdy film jest zwykłym plikiem, zapisuje się od razu. Gdy strona strumieniuje (YouTube, Vimeo, Facebook, X, Instagram, TikTok, CDA, odtwarzacze portali), Myhrome przekazuje stronę odtwarzacza do yt-dlp z ciasteczkami z przeglądarki, więc pobierze to, co oglądasz po zalogowaniu. Obraz i dźwięk łączy FFmpeg do MP4, dźwięk zapisuje się jako MP3. yt-dlp aktualizuje się sam raz dziennie. Jeśli YouTube wymaga osobnego silnika JavaScript, Myhrome jednorazowo pobierze Deno. W panelu „Zapisz wideo lub audio” jest też przycisk „Pobierz wideo z tej strony”.

Android: zwykłe pliki oraz strumienie HLS/DASH zapisuje się bez zmian (Media3). Dla odtwarzaczy bez pliku (np. YouTube) menu proponuje nagranie. Nagrania trafiają do Pobrane/Myhrome.

Materiałów z DRM (Netflix, Disney+, część VOD) nie da się pobrać ani nagrać. Myhrome tego nie obchodzi.

## Budowanie

1. `cd desktop && npm ci`
2. opcjonalnie świeże listy: `node tools/update-filters.cjs` (w katalogu projektu, wymaga sieci)
3. `node tools/prepare-assets.cjs` kompiluje silniki filtrów i generuje skrypty dla Windows i Androida.
4. Windows: `python tools/package-windows.py` (pobiera Electron, FFmpeg i yt-dlp.exe, sprawdza sumy SHA-256).
5. Android: JDK 21, SDK 37.0, Build Tools 36, w katalogu android `gradlew assembleDebug`. Do aktualizacji istniejącej instalacji potrzebny jest dotychczasowy klucz testowy (pominięty w archiwum).

Testy: `cd desktop && npm test`. Testy w przeglądarce: `PLAYWRIGHT_MODULE=ścieżka/do/playwright node --test test/page.e2e.cjs`.
