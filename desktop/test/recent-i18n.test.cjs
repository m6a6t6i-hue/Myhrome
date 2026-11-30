'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {tr,setLang}=require('../../shared/i18n.cjs');
const EN=require('../../shared/i18n-en.json');
test('recent video tools, downloads, install and page tools have PL and EN labels',()=>{
 const keys=['Jasność','Kontrast','Nasycenie','Odcień','Pętla','Obraz','Wyłącz','Cały film','Ustaw A','Ustaw B','Ustaw punkt A','Ustaw punkt B','Odbicie poziome','Reset obrazu','Ustawienia wideo','Obróć wideo o 90°','Narzędzia strony','Strona','Pobieranie','Formularze','Pobrać aplikację?','Pobrać plik?','Pobierz','Zapis do:','Instaluj tylko aplikacje z zaufanych źródeł.','Zainstalować aplikację?','Instaluj','Zezwól na instalowanie aplikacji','Nie udzielono zgody na instalację.','Nie można uruchomić instalatora. Otwórz APK w folderze Pobrane / Myhrome.','Nie można otworzyć pliku.','Nie udało się otworzyć pobierania.','Wznawianie pobierania','Dostępna jest nowa wersja','Polski','Angielski','Niemiecki','Francuski','Hiszpański','Włoski','Ukraiński','Japoński'];
 for(const key of keys){assert.ok(Object.hasOwn(EN,key),'missing '+key);setLang('pl');assert.equal(tr(key),key);setLang('en');assert.equal(tr(key),EN[key]);assert.notEqual(tr(key),key);}
 setLang('pl');
});
