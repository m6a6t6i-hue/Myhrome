# Myhrome 0.3.0

Sprawdzone w tym środowisku (Linux):
- `npm test` w desktop: 27 testów, 0 błędów. Silniki filtrów (blokada sieci, surogaty skryptów reklamowych, filtry wyglądu, scriptlety YouTube), wyjątki stron, zwijanie pustych miejsc po reklamach, przyciski zgód PL/EN/DE, rozszerzenie Android w piaskownicy (handshake z MainActivity, dwa silniki, zwijanie, zgody, wyjątek strony), pobieranie stron przez prawdziwy yt-dlp 2026.11.23 z ciasteczkami (MP4 i MP3), konwersje FFmpeg.
- `test/page.e2e.cjs` w Chromium (Playwright): zwijanie ramki reklamowej, slotu GPT i „REKLAMA”, blokada pop-up i pop-under przy zachowaniu zwykłych linków, odmowa powiadomień, nieznany baner cookies zaakceptowany w tle z odblokowaniem przewijania, OneTrust zaakceptowany regułą, nakładka newslettera usunięta, menu wideo przez przezroczystą nakładkę (pełny ekran, pobierz, nagraj, strumień bez pliku przekazany do yt-dlp).
- Proces główny Windows uruchomiony na atrapie modułu Electron: rejestracja IPC, scriptlety przed skryptami strony, blokada żądań, przełączniki zgód i wyjątków, kolejka pobierania.

Niesprawdzone tutaj (brak dostępu do sieci Google/Mozilla i GitHub Releases): budowa APK, paczka Windows, uruchomienie prawdziwego Electron 45, GeckoView na telefonie, pobieranie z YouTube i innych serwisów na żywo. Zmiany Java ograniczono do tekstów i wersji. Przed wydaniem: `gradlew assembleDebug`, `python tools/package-windows.py` i krótki test na Galaxy S21 Ultra oraz Windows 11.
