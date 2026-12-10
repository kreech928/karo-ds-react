# Karo – statyczna strona szkoły jazdy

Uruchom `npm ci`, a następnie `npm run dev`. Polecenie `npm run build` generuje statyczne pliki w `dist/`, a `npm run preview` uruchamia lokalny podgląd. Testy uruchomisz poleceniem `npm test`.

Przed publikacją uzupełnij publiczny adres witryny i zweryfikowane dane kontaktowe według `.env.example`. Vite odczytuje te wartości podczas kompilacji, np. z `.env.production`. Adres w `SITE_URL` powinien być adresem HTTPS bez ścieżki.
