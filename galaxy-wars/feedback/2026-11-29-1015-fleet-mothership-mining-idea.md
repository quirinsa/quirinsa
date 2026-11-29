# Idee: Flaggschiff + Begleitflotte, Mining, Bauen statt Kaufen – 2026-11-29 10:15

Status: **nur Diskussion, NICHT einbauen.** Erst später entscheiden und ggf. als Prototyp testen.

## Quirins Idee (aus dem Chat)

Mischung aus Dark Orbit und Infinite Galaxy:
- **Flaggschiff:** Man fliegt nicht nur ein Schiff, sondern ein Flaggschiff (Mutterschiff).
- **Begleitschiffe:** Dazu kommen Begleitschiffe, die man **bauen** muss. Im Kampf werden zuerst die Begleiter
  zerstört, danach das Flaggschiff.
- **Menüs nur an der Homebase:** Bau- und Kaufmenüs lassen sich nur dort öffnen (wie in Infinite Galaxy).
- **Ressourcen:** Ressourcen sind die zentrale Frage: Wie viel hat man, um Schiffe nachzubauen, und woher
  kommen sie? Eher über **Mining**, aber natürlich gibt es weiterhin Aliens, die man abschießen muss.
- **Missionen:** Missionen, die man erledigen muss.
- **Zentrum/Research:** Im Zentrum bessere Schiffe bauen oder per **Research** skillen.
- **Hauptsorge:** Nicht das Infinite-Galaxy-Problem haben, bei dem Langzeitspieler uneinholbar vorne sind und
  Neue zu weit hinten.
- **Offene Frage:** Funktioniert eine Flotte im schnellen Multiplayer überhaupt?

## Entscheidungen von Quirin (2026-11-29, Chat)

| Thema | Entscheidung |
|---|---|
| Begleiter statt Drohnen? | **Offen.** Noch unklar, was besser ist und wie es aussieht. Später entscheiden. |
| Bau-Timer | **Keine langen Timer.** Das Spiel soll eher instant sein: Upgrades sofort nutzbar, sobald erwirtschaftet. Höchstens kurze, begrenzte Zeit, vielleicht gar kein Timer. |
| Bauen statt Kaufen | **Ja, eher eine Ressourcenfrage.** Schiffe werden aus Ressourcen gebaut statt mit Credits gekauft. |
| Ladung beim Tod | **Geht verloren.** |
| Research | **Soll den Einstieg erleichtern**, nicht der Langzeit-Grind sein. Den Grind sollen später andere Mechaniken übernehmen. |

## Einschätzung von Claude (Diskussion, keine Entscheidung)

### Stärken
- **Kommandanten-Gefühl:** Verluste bauen sich auf (erst Begleiter, dann Flaggschiff). Kämpfe bekommen
  Rückzugs-Entscheidungen.
- **PvP mit echtem Risiko** über Ressourcenverlust, passend zur früheren Notiz „PvP muss echte Nachteile haben".
- **Mining als ruhiger zweiter Modus** für kurze Handy-Sessions. Mining-Felder werden automatisch Konfliktzonen.
- **Überschneidung mit der bestehenden Roadmap:** Begleiter ↔ Drohnen (PR-1), Bauen/Mining ↔ Crafting
  (PR-7), Research ↔ Skill-Baum (PR-8). Das ist eher ein Umbau dieser Punkte als eine Zusatzschicht.

### Risiken und Gegenmittel

**1. Veteranen-Schere (Infinite-Galaxy-Problem).** Gegenmittel:
- Flottengröße hart begrenzen (z. B. „Kommandopunkte": Flaggschiff + max. 4 Begleiter, nach Wochen erreichbar,
  nicht nach Jahren).
- Research schaltet eher **Seitwärts-Optionen** frei (Rollen, Varianten) als reine Stärke. Wo es stärker wird:
  abnehmender Nutzen.
- Aufholhilfe für Neue (Research/Bau günstiger unter dem Server-Durchschnitt). Passt zu „Research erleichtert den
  Einstieg".
- Karten nach Stärke trennen (Anfänger-Sektoren mit Flottenstärke-Limit, gefährliche Zonen für die Großen).
- Kein Echtgeld zum Überspringen. Entfällt ohnehin weitgehend, weil es keine langen Timer gibt.

**2. Steuerung im Fast-Paced-Multiplayer am Handy.**
- Begleiter steuern sich selbst: folgen dir und greifen dein Ziel an.
- Der Spieler gibt nur 2–3 Befehle: Angriff, Formation und Schutz, Rückzug.
- **Technisch machbar:** Begleiter sind serverseitig wie NPCs. 100 Spieler × 4 Begleiter = 400 Objekte, das ist
  für den aktuellen Server unkritisch.

**3. Menüs nur an der Homebase.** Das gibt der Basis Bedeutung, kann am Handy aber nerven. Vorschlag:
- Bauen, Kaufen, Research und Umrüsten nur in der Schutzzone der Basis.
- Anschauen und Planen überall.

### Möglicher Ablauf (Skizze)
- **Ressourcen:** 2–3 Erzsorten aus Asteroidenfeldern plus Drops von Aliens.
- **Laderaum:** Erz kommt in den Laderaum und muss zur Basis zurückgeflogen werden. **Beim Tod geht die Ladung
  verloren** und wird zur Beute für den Gegner.
- **Bauen:** An der Basis aus Ressourcen bauen, sofort einsatzbereit (kein oder sehr kurzer Timer).
- **Reparatur:** Zerstörte Begleiter müssen neu gebaut werden. Das Flaggschiff wird an der Basis kostenlos
  repariert (vgl. frühere Notiz).
- **Missionen:** z. B. Erz liefern, Konvoi eskortieren, Mining-Feld verteidigen.
- **Fokus:** Der Kampf bleibt im Mittelpunkt. Mining und Bauen liefern dem Kampf zu, kein reines Aufbau-Spiel.

### Vorschlag fürs Vorgehen (wenn entschieden)
Erst ein **kleiner Prototyp**: ein Flaggschiff, ein Begleiter-Typ (max. 2), ein Erz, Bauen an der Basis. Quirin
spielt ihn und entscheidet dann, bevor Research, Kommandopunkte und Missionen dazukommen.

## Offene Fragen für später
- Begleiter, Drohnen oder beides? Wie sehen Begleiter aus (eigene Sprites, Formationen)?
- Welche Mechanik übernimmt später den Langzeit-Grind (Saisons, Ränge, Clan-Ziele, kosmetische Ziele)?
- Wie viel Ladung geht beim Tod verloren (alles oder ein Teil)? Kann der Gegner sie aufsammeln?
- Ersetzt Bauen das Kaufen komplett, auch für Waffen, Raketen und Module? Oder nur für Schiffe?
- Wie passt das zu den bestehenden Credits und zu Aether (Premium nur für temporäre Boni)?

---

## Prototyp gebaut (Branch `claude/fleet-prototype`, 2026-11-29)

Auf Quirins Wunsch als **separater Branch**. Der Hauptbranch `claude/happy-mayer-qmoe1o` ist unverändert.

**Enthalten (kleiner Kern):**
- **Asteroiden** mit dem Erz **Iridite** (20 pro Sektor, in der Rift doppelt so ergiebig). Abbau: Asteroid
  antippen, dann Angriff. 18 Erz pro Sekunde, Reichweite 420.
- **Laderaum** pro Schiff (Sparrow 120, Falcon 200, Bastion 320, Warden 400 …). Wird automatisch an der eigenen
  Station entladen.
- **Beim Tod** fällt die ganze Ladung als Erzkiste ins All, die andere einsammeln können. Die Begleiter gehen
  mit dem Flaggschiff verloren.
- **Werft** (Menü → Fleet): Lancer-Begleiter für 100 Iridite, **ohne Timer**, nur an der eigenen Station,
  maximal 2.
- **Begleiter:** fliegen in Formation, feuern auf dein Ziel und **fangen 80 % des Schadens ab**, der auf dich
  zielt, solange sie leben und in der Nähe sind. Gegner können sie gezielt abschießen (Belohnung 600 Credits).
- **Erster Kreislauf:** eine volle Sparrow-Ladung entspricht einem Begleiter.

**Bewusst noch nicht:** Research, Kommandopunkte, Missionen, mehrere Erzsorten, Begleiter-Befehle
(Angriff/Schutz/Rückzug), Bauen statt Kaufen für Waffen und Module.

**Zum Testen:**
```bash
cd ~/quirinsa && git fetch origin && git checkout claude/fleet-prototype
cd galaxy-wars && npm install && npm run dev
```
Zurück zum Hauptstand: `git checkout claude/happy-mayer-qmoe1o`.
