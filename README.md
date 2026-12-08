# New Year Party – RSVP-website

Live: https://felix073.github.io/new-year-party/
Gastenlijst (alleen organisator): https://felix073.github.io/new-year-party/#host – pincode `HOST_PIN` in `Code.gs`.
Man/vrouw-verhouding staat onderaan de gastenlijst (#host, of direct via #ratio) en opent met dezelfde pincode.

Gasten geven aan of ze komen (ja/misschien/nee), met hoeveel personen (met naam van iedere meegenomen gast) en wat ze meenemen. Op `#host` zie je de volledige lijst, het verwachte aantal, het meeneem-rapport, *Kopieer rapport* (tekst voor WhatsApp) en *Print / PDF*.

## Opslag

De antwoorden worden opgeslagen in het Google Apps Script-project **New Year Party RSVP** (account van Felix), in de *Script properties*. Er is geen Google Sheet nodig, en het telt niet mee voor de Drive-opslag.

- `Code.gs` in deze repo is een kopie van de code in dat project.
- Wijzig je `Code.gs`, plak het dan in het Apps Script-project en kies **Implementeren → Implementaties beheren → Bewerken → Nieuwe versie**. De URL blijft dan hetzelfde.
- Een antwoord verwijderen: Apps Script-project → Projectinstellingen → Scriptproperty's bewerken.

## Aanpassen

- Datum/tijd aftellen: `const PARTY = new Date(2026, 11, 31, 20, 0, 0);` (maand 11 = december).
- Categorieën voor *Neem je iets mee?*: `BRING` bovenaan het script in `index.html`.
- Contactgegevens: sectie *Vragen?* in `index.html`.
- Blacklist: `BLACKLIST` bovenaan het script in `index.html` én in `Code.gs` (beide aanpassen). Namen op die lijst kunnen zich niet aanmelden en niet als gast worden meegenomen.

## Meldingen op je telefoon

Installeer de site als app (Safari → Delen → Zet op beginscherm), open de app, log in met de pincode en tik op *Meldingen aanzetten*. De backend stuurt dan bij elke nieuwe of gewijzigde aanmelding een pushmelding (Web Push via Apple). Het script maakt zelf een sleutelpaar aan in zijn Script Properties (`VAPID_PRIVATE`/`VAPID_PUBLIC`); de privésleutel staat nergens anders.
