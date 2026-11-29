# Ideen: Schiffssysteme, Raketen, Abwehr – 2026-11-29 01:53

Nur Ideen, nichts beauftragt, kein Coding. Quirin hat den neuen Release (Raketen-Nodes) gelesen und fand ihn gut.

## Von Quirin (Diktat)
- Verschiedene **Systeme am Schiff installierbar**, nicht nur Schild und Waffen. Jedes System kostet einen **Slot**.
- **Point Defense / Flak:** wehrt Raketen ab (Raketen werden abgeschossen). Soll **Tiers** haben (wie viele Raketen gleichzeitig abgewehrt werden können).
- **Raketentypen mit unterschiedlichen Stats:**
  - **Cluster:** teilt sich auf, fliegt als Dumbfire weiter. Point Defense kann nicht alles abschießen.
  - **Swarm:** viele Raketen auf einmal, manche treffen, manche werden abgeschossen.
  - **Torpedo / Nuke:** Heavy Hitter, leicht abzuschießen. "Torpedo" ergibt im Weltall wenig Sinn, vielleicht **Nuke** oder anderer Name.
  - **Dumbfire:** unsicher, ob es auf iOS Sinn ergibt (schwer zu steuern).
  - **Targeting/Homing:** eigene Lenkung als Stat.
- **Minen:** unsichtbar, explodieren bei Kontakt, verschiedene Effekte je Minentyp (wie im Vorbild).

## Vorschläge von Claude (nicht von Quirin, nur Anregungen)
- Slot-System: Waffen, Schild, Rüstung, Utility (Point Defense, ECM/Störsender, Scanner, Reparatur-Drohne).
- Point Defense: Tier = Anzahl Abschüsse pro Sekunde und Reichweite, eigene Nachladezeit. Gegenspiel: Swarm und Cluster überlasten sie.
- ECM / Flares: bricht Homing ab, wirkt nicht gegen Dumbfire und Torpedos.
- Dumbfire mit Auto-Aim-Assist auf Touch (nur grobe Zielrichtung).
- Minentypen: Schadens-, EMP- (Schild aus), Slow-, Rauch-/Sensor-Minen. Gegenmittel: Scanner-Slot macht sie sichtbar.
- Stein-Schere-Papier: Homing schlägt langsame Ziele, Point Defense schlägt wenige große Raketen, Swarm schlägt Point Defense, ECM schlägt Homing.
- Wichtig für Fairness: Alles nur über Spielen oder Credits erhältlich, keine dauerhaften Pay-Vorteile (siehe Release-Notes-Datei).

---

## Nachtrag 2026-11-29 01:55: Speed als eigene Dimension (Quirin, Diktat)
Nur Ideen, nichts beauftragt.

### Von Quirin
- **Speed fehlt bisher im Gesamtbild.** Schiffe haben unterschiedliche Geschwindigkeiten. Wer schneller ist, kann anderen Schiffen **entkommen**.
- **Speed-Module** zum Einbauen (Afterdrive o. Ä.), nicht nur ein aktivierbarer Booster, sondern echte Slot-Module.
- **Raketen vs. Speed:**
  - **Torpedos** (oder Nuke): man kann ihnen **wegfliegen**.
  - **Swarm Missiles:** relativ schnell, man kann ihnen **nicht** wegfliegen.
  - **Cluster:** vermutlich wegfliegbar (nicht entschieden).
  - Das muss noch durchdacht werden.

### Von Claude (Vorschläge, nicht von Quirin)
- Rakete bekommt Speed und Lebensdauer (Treibstoff). Wer schneller ist und lange genug ausweicht, lässt sie auslaufen.
- Grobe Richtung: Torpedo langsam und lange Lebensdauer, Cluster mittel, Swarm schnell und kurze Lebensdauer, Homing mittel mit Lenkung.
- Konter ergänzen: Speed-Modul (Wegfliegen) vs. Point Defense (Abschießen) vs. Störsender (Homing abbrechen). Jeder Konter kostet einen Slot.
- Speed-Module brauchen einen Nachteil (Slot, Energie oder weniger Schild), sonst baut jeder nur Speed.
- Speed auch für PvP: Fliehen vor Angreifern und Rückzug zum Gate. Das hängt mit den Schutzzonen und dem Risiko-Gedanken zusammen (siehe frühere Notizen).

---

## Nachtrag 2026-11-29 01:56: Kein extra Nachteil für Speed nötig + Combat-Timeout (Quirin, Diktat)
Nur Ideen, nichts beauftragt. Korrektur zu Claudes Vorschlag im Nachtrag 01:55.

- **Speed braucht keinen künstlichen Nachteil.** Der Nachteil ist der **Slot**: Wer Speed-Module einbaut, hat weniger Platz für Damage oder Shield. Man spezialisiert sich auf **Damage, Shield oder Speed**. Speed macht nicht automatisch tankiger oder stärker.
- Daher bleibt der frühere Vorschlag "Energie/weniger Schild als Preis" **nicht** bestehen (Quirin sieht kein Problem).
- **Flucht gesperrt im Kampf:** Auf manchen Maps (z. B. den gefährlichen mittleren Maps) kann man nicht fliehen, sobald man im Combat ist. Dafür braucht es einen **Combat-Timeout / Countdown**: Nach dem letzten Kampf-Kontakt läuft ein Timer, erst danach ist Flucht/Sprung durchs Gate wieder möglich.
- Offen: Länge des Timers, ob er pro Map unterschiedlich ist, was ihn zurücksetzt (Schaden gegeben/erhalten).
