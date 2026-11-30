# Myhrome

Prywatna przeglądarka na Androida i Windows. Działa jak te, do których jesteś przyzwyczajony,
tylko bez tego, co przeszkadza, i z tym, czego naprawdę potrzebujesz.

- Bez reklam, wyskakujących okien i pytań o cookies (zgody obsługiwane w tle).
- Zapis wideo, dźwięku i transmisji ze stron, także tam, gdzie zwykłe przeglądarki nie pozwalają.
- Pełnoekranowe sterowanie wideo: pasek przewijania, szybkość, gesty jasności i głośności.
- Notatki jako karty: tekst i zdjęcia, zapamiętane do zamknięcia karty.
- Synchronizacja karty z innym Myhrome w sieci lokalnej (telefon i PC, w obie strony).
- Ochrona prywatności: usuwanie parametrów śledzących, GPC, izolacja cookies stron trzecich, blokada odciskiem palca lub Windows Hello.
- Polski i angielski.
- Wyszukiwanie kart, przypinanie i grupowanie kart, dzielony widok Windows (seria 0.8, testy natywne w toku).
- Tryb czytania, tłumaczenie przez Google Translate, zapis PDF do czytania offline. Nie jest to instalacja PWA ani pełna kopia interaktywnej strony.

Pobieranie: strona Myappz. Autor: Mateusz Kanik, [kanik.dev](https://kanik.dev). Opis funkcji: [docs/OPIS.md](docs/OPIS.md).

## Budowanie

- Zasoby wspólne: `cd desktop && npm ci && cd .. && node tools/prepare-assets.cjs`.
- Android (GeckoView, arm64): `cd android && gradle assembleDebug`. Klucz podpisu nie jest w repozytorium;
  w CI wymagane są sekrety `MYHROME_DEBUG_KEYSTORE` i `MYHROME_ANDROID_KEYSTORE_PASSWORD` oraz zmienna repozytorium `MYHROME_ANDROID_CERT_SHA256`. Brak klucza lub inny certyfikat blokuje APK. Szczegóły: [Android signing](docs/ANDROID_SIGNING.md).
- Windows (Electron): `python tools/package-windows.py`, instalator `tools/installer.nsi` (NSIS).
- Testy: `cd desktop && npm test && npm run test:e2e`.

## Licencja

GNU GPL v3, zob. [LICENSE](LICENSE). Składniki zewnętrzne zachowują własne licencje: [THIRD_PARTY.md](THIRD_PARTY.md).

---

**English.** Myhrome is a private browser for Android and Windows: no ads, pop-ups or cookie prompts,
saving of video, audio and streams, notepad tabs, tab sync over the local network, Polish and English UI.
Build steps above. Licensed under GNU GPL v3; third-party components keep their own licenses.
