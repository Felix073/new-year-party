# New Year Party – RSVP-website

Gasten openen de link, vullen hun naam in, kiezen **Ja / Misschien / Nee**, geven aan met hoeveel personen ze komen (met de **naam van iedere meegenomen gast**) en wat ze **meenemen** (drinken, hapjes, oliebollen enz.).

- **Voor iedereen** zichtbaar: hoeveel mensen er komen, een muur met namen ("Wie komt er?") en wat er al wordt meegenomen. Zo voorkom je dat iedereen chips meeneemt.
- **Alleen voor jou** op `#host` (bijv. `https://jouwsite.nl/#host`), met pincode: de volledige gastenlijst met totalen, een verwacht aantal (ja + de helft van misschien), de namen van alle meegenomen gasten, berichten, en het **meeneem-rapport** per categorie. Via *Kopieer rapport* krijg je het hele overzicht als tekst (bijv. voor WhatsApp), en via *Print / PDF* kun je het als PDF opslaan.

Zonder koppeling draait de site in **demo-modus**: antwoorden blijven dan alleen in je eigen browser, en de pincode is `demo`.

## 1. Opslag koppelen (Google Sheet, ±5 minuten)

1. Maak een nieuwe Google Sheet aan, bijvoorbeeld "Nieuwjaar RSVP".
2. Ga naar **Extensies → Apps Script**.
3. Vervang de code door de inhoud van `Code.gs` en kies bij `HOST_PIN` je eigen pincode.
4. Klik op **Implementeren → Nieuwe implementatie** en kies als type **Web-app**:
   - Uitvoeren als: **Ik**
   - Wie heeft toegang: **Iedereen**
5. Geef toestemming (bij "Google heeft deze app niet geverifieerd" kies je *Geavanceerd → Ga naar …*).
6. Kopieer de **Web-app-URL** (die eindigt op `/exec`).
7. Open `index.html` en plak die URL bij `const API_URL = "";` (onderaan, in het script).

Alle reacties komen in het tabblad **RSVP** van je Sheet. Als iemand opnieuw reageert vanaf dezelfde telefoon, wordt zijn eerdere antwoord bijgewerkt in plaats van dubbel toegevoegd.

> Wijzig je later `Code.gs`, kies dan **Implementaties beheren → Bewerken → Nieuwe versie**, dan blijft de URL hetzelfde.

## 2. Online zetten

- **GitHub Pages**: maak een repo aan, zet `index.html` erin en zet onder *Settings → Pages* de branch `main` aan.
- Of sleep de map naar **Netlify Drop** (app.netlify.com/drop).

Deel daarna de link met je gasten (bijvoorbeeld samen met de flyer in de groepsapp).

## Aanpassen

- Datum en tijd voor het aftellen: `const PARTY = new Date(2026, 11, 31, 20, 0, 0);` (maand 11 = december).
- Maximaal aantal personen per aanmelding: 10 (in `index.html` en `Code.gs`).
- Categorieën voor *Neem je iets mee?*: de lijst `BRING` bovenaan het script in `index.html`.
- Gebruikte je al een eerdere versie van `Code.gs`? Verwijder dan het tabblad **RSVP** in je Sheet, zodat het opnieuw wordt aangemaakt met de nieuwe kolommen.
