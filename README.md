# Karo – statyczna strona szkoły jazdy

Uruchom `npm ci`, a następnie `npm run dev`. Polecenie `npm run build` generuje statyczne pliki w `dist/`, a `npm run preview` uruchamia lokalny podgląd. Testy uruchomisz poleceniem `npm test`.

Przed publikacją uzupełnij publiczny adres witryny i zweryfikowane dane kontaktowe według `.env.example`. Vite odczytuje te wartości podczas kompilacji, np. z `.env.production`. Adres w `SITE_URL` powinien być adresem HTTPS bez ścieżki.

## Publikacja przez FTP

Ustaw `SITE_URL=https://karonaukajazdy.pl` i wykonaj `npm run build`. Wgraj **zawartość** katalogu `dist/` do katalogu dokumentów domeny, tak aby plik `index.html` znalazł się bezpośrednio w tym katalogu. Zbudowana strona zawiera również `robots.txt` i `sitemap.xml`.

W tej wersji formularz kontaktowy jest wyłączony. Telefon, e-mail i Instagram działają na hostingu statycznym. Do wgrania potrzebne są wyłącznie pliki z `dist/`.

## Formularz kontaktowy

Formularz używa endpointu `POST /api/contact`. Wiadomości są wysyłane z i na `kontakt@karonaukajazdy.pl`. Pole „Odpowiedz do” zawiera adres osoby wypełniającej formularz.

Ustaw `SMTP_PASSWORD` w lokalnym, ignorowanym przez Git pliku `.env` albo jako sekret środowiskowy hostingu. Domyślny serwer OVH to `smtp.mail.ovh.net` przez TLS na porcie 465. Po zmianie sekretu uruchom serwer ponownie.

W produkcji użyj `npm run build`, a następnie `npm start` z Node 24. Ten proces udostępnia zarówno `dist/`, jak i endpoint. Przy hostingu wyłącznie statycznym skieruj `/api/contact` do procesu Node pod tą samą domeną i zachowaj nagłówek Host. Domyślny adres nasłuchu to `127.0.0.1:3000`. Zmienne `HOST` i `PORT` pozwalają go zmienić.
