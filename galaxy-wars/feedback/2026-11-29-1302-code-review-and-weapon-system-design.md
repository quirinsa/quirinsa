# Galaxy Wars: Code-Review-Beobachtungen + Waffensystem-Design (2026-11-29 13:02, Europe/Berlin)

Teil 1 sind Beobachtungen von Claude aus dem Code (nicht gespielt). Teil 2 ist Quirins Design-Feedback zu Schadenstypen und Waffen. Ergänzt 2026-11-29-1256-impact-feel-feedback.md.

# Teil 1: Beobachtungen aus dem Code

## 7. Impact ist hauptsächlich ein Tuning-Problem, kein Feature-Mangel
- Der Client hat bereits Screenshake, Hit-Flash, schwebende Schadenszahlen, Haptik, Mündungsfeuer und Einschlagfunken (`client/src/game/game.ts`).
- Dieselben Effekte laufen bei einer Mite (500 Hull) und bei einer Hydra (60.000 Hull). Ein großer Abschuss fühlt sich nicht größer an.
- Eine Skarn (1.400 Hull + 1.000 Schild) stirbt nach wenigen 120er-Volleys.
- Vermutung: Effektstärke und Gegnerzähigkeit skalieren nicht zusammen. Große Kills sollen ein größeres Ereignis sein.

## 8. Loot ist eine Server-Änderung, nicht nur eine Animation
- `reward()` in `server/src/game/world.ts` schreibt Credits, XP und Aether dem Spieler sofort beim Tod gut. Der Client bekommt nur eine "loot"-Nachricht.
- Pickup-Loot braucht eine neue Drop-Entity auf dem Server (wie die bestehenden Boxen, `BOX_PICKUP_RADIUS`), ggf. mit Ablaufzeit.
- Offene Design-Fragen: Verfällt Loot? Kann ein anderer Spieler es aufsammeln? Was passiert bei Gruppen-Kills?
- Bezieht sich auf Punkt 2 aus 2026-11-29-1256-impact-feel-feedback.md.

## 9. Wahrscheinliche Ursache für "kein Sound"
- `sfx()` in `client/src/audio.ts` kehrt still zurück, wenn der AudioContext nicht läuft. Der Fehler ist unsichtbar.
- Entsperrt wird erst beim ersten Tap. Auf dem iPhone wird Web Audio zusätzlich vom Stumm-Schalter (Ringer) stummgeschaltet: zuerst den Schalter prüfen.
- Verbesserung: Hinweis "Tippen für Sound" oder ein Log, wenn Audio nicht startet.

## 10. Gatling ist nur ein Wert
- Gatling ist eine Waffenklasse (`cls: 'gatling'`) mit anderen Zahlen. Im Rendering gibt es keine Unterscheidung, die Visuals müssen von Grund auf gebaut werden.

## 11. Beim Playtesten prüfen
- Balance: Aether-Waffen (Premium) sind im Verhältnis zum Schaden günstig. Der Nuke (Level 8) macht 8.000 pro Treffer. Pay-to-win könnte später ein Thema werden.
- Tempo: Die ersten Level und das Tutorial sind evtl. zu schnell. Eine Mite gibt 400 XP, das Frühspiel könnte in wenigen Minuten vorbei sein.
- Handy-UI: Die Layout-Probleme aus der ersten Runde (Banner, Safe Areas) betreffen jede erste Session, deshalb hohe Priorität.

# Teil 2: Quirins Feedback zum Waffensystem

## 12. Schadenstypen funktionieren nicht
- Die unterschiedlichen Schadenstypen je Waffe (Energie/Kinetik, Schild-/Hull-Multiplikatoren, Waffenklassen pulse/beam/gatling/rail) haben aus Quirins Sicht nicht funktioniert.
- Gründe:
  - Das Spiel ist nicht tief genug, damit das Zusammenspiel der Schadenstypen Sinn ergibt.
  - Auf dem Handy ist die Oberfläche zu klein/umständlich, um die Typen zu unterscheiden und bewusst zu nutzen.
- Raketen: Sie sollten eine deutlich größere Reichweite haben (aktuell nicht so).
- Aufgabe: Bewerten, ob das Schadenstyp-System vereinfacht oder entfernt werden soll (z. B. ein einheitlicher Schaden pro Waffe, Unterschiede nur über Reichweite, Feuerrate und Optik). Vorschlag machen, nicht sofort umbauen.

## 13. Waffen lassen sich nicht umschalten, es gibt keine echten Builds
- Man kann nicht festlegen "heute feuere ich nur Gatling" oder "nur Laser". Man rüstet nur Items aus, alles ausgerüstete feuert gleichzeitig.
- Das Startschiff hat nur 1 bis 2 Waffen (Sparrow: `laserSlots: 1`, Wasp: 2), also gibt es dort nichts zu wählen.
- Damit sind Waffenklassen und Schadenstypen als Entscheidung für den Spieler praktisch wirkungslos. Quirin hält diese Design-Entscheidung für fraglich.
- Aufgabe: Optionen prüfen, z. B. Waffen-Umschalter im Kampf (1 Waffengruppe aktiv), mehrere Munitionstypen statt Waffenklassen (wie in Dark Orbit), oder Schadenstypen ganz streichen. Pro Option kurz Vor- und Nachteile für Touch-Bedienung nennen.

## 14. Es fehlen viele Items aus Dark Orbit
- Quirin vermutet, dass viele Items aus Dark Orbit fehlen.
- Aufgabe: Eine Liste Dark-Orbit-Items vs. aktuelle Galaxy-Wars-Items erstellen (Anknüpfung: 2026-11-29-0145-darkorbit-reference-research.md) und vorschlagen, welche zum Spiel passen. Noch nicht einbauen.
- Details folgen, Quirin hat angekündigt, dass es noch viel mehr Feedback geben wird.
