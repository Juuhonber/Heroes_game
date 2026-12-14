/*
 * JOULUPIANON KAPPALEET
 * =====================
 * Uuden kappaleen lisääminen: kopioi alla oleva kappale-olio, muuta tiedot
 * ja lisää se SONGS-listaan pilkulla erotettuna. Muuta ei tarvitse tehdä.
 *
 * melody   Sävelet välilyönnein erotettuina. Tahtiviiva | on vapaaehtoinen,
 *          mutta helpottaa lukemista ja jakaa sanat riveihin.
 *          Sävel = kirjain + (#/b) + oktaavi, esim. C4 (keski-C), F#4, Bb3.
 *          Kirjoita H-sävel kansainvälisesti B:nä (näytetään H:na) tai H:na.
 *          Kesto iskuina kaksoispisteen jälkeen, oletus 1 (neljäsosanuotti):
 *            C4:2 = puolinuotti, C4:0.5 = kahdeksasosa, C4:1.5 = pisteellinen
 *            neljäsosa, C4:4 = kokonuotti. Tauko: R:1
 * verses   Säkeistöt. Tavut välilyönnein, yksi tavu jokaista säveltä kohden
 *          (tauot ohitetaan). Merkki _ tarkoittaa, että edellinen tavu jatkuu
 *          seuraavalle sävelelle. Tahtiviivat | saa kirjoittaa samoihin
 *          kohtiin kuin melodiassa.
 * tempo    Perustempo iskua minuutissa (nopeussäädin kertoo tämän).
 */
window.SONGS = [
  {
    id: "joulupuu",
    title: "Joulupuu on rakennettu",
    emoji: "🎄",
    tempo: 96,
    beatsPerBar: 4,
    source:
      "Suomalainen kansansävelmä. Sävelet tarkistettu Janne Ojajärven " +
      "nuottilehdestä (Huuliharppu.fi, 2014), a-molli, 4/4, 8 tahtia.",
    melody:
      "C4 C4 B3 A3 | E4 E4 D4 C4 | A4 A4 G4 F4:0.5 E4:0.5 | D4 D4 E4:2 |" +
      "A4 A4 G4 F4 | E4 E4 F4 D4 | C4 C4 B3 B3 | A3 A3 A3:2",
    verses: [
      "Jou lu puu on | ra ken net tu, | jou lu on jo _ | o vel la. |" +
        "Na mu si a | ri pus tet tu | om pi kuu sen | ok sil la.",
      "Kuu sen pie net | kynt ti läi set | va lai se vat _ | kau niis ti. |" +
        "Ym pä ril lä | lap su kai set | lau le le vat | su los ti.",
    ],
  },
];
