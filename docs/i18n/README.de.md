# dsh-netloss

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · **Deutsch** · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md) · [Italiano](README.it.md)

Eine Live-Paketverlustanzeige über dem Chat-Eingabefeld von DeepSeek Harness.

dsh-netloss hält die aktuelle Qualität deines Netzwerks direkt über dem Chat-Eingabefeld sichtbar: Der Host-Prozess sondiert deine Ziele mit dem System-`ping`, und die Seite zeigt die Paketverlustrate und die durchschnittliche RTT des schlechtesten Links, alle paar Sekunden aktualisiert. Klicke auf die Pille, um Ziele, Abtastintervall und Mittelungsfenster zu bearbeiten – Änderungen wirken sofort und werden in `~/.dsh/dsh-netloss.json` gespeichert.

## Funktionen

- **Live-Messwerte** — standardmäßig eine ICMP-Sonde pro Ziel alle 3 Sekunden, mit einem gleitenden Fenster von 20 Messwerten.
- **Schlechtester Link zuerst** — die Pille meldet den höchsten Verlust über alle Ziele, sodass ein verschlechterter Pfad nie im Durchschnitt untergeht.
- **Details beim Überfahren** — Verlust, Latenz, Jitter sowie Empfangs-/Sendeanzahl pro Ziel, dazu ein Sparkline der letzten Runden.
- **Klicken zum Konfigurieren** — Ziele, Abtastintervall und Fenster mit praktischen Voreinstellungen; Einstellungen werden gespeichert und beim Neustart wiederhergestellt.
- **Klein und eigenständig** — die Host-Seite nutzt nur Node.js-Bordmittel; keine Telemetrie und keine Anfragen an Dritte.

## Vorschau

![Live-Anzeige für Paketverlust über dem Chat-Eingabefeld](../../docs/images/en/pill.png)

![Beim Überfahren: Verlust, Latenz, Jitter und Sparkline je Ziel](../../docs/images/en/details.png)

![Einstellungskarte für Paketverlust: Ziele, Intervall und Fenster](../../docs/images/en/settings.png)

| Farbe | Bedeutung |
| --- | --- |
| Grün | 0 % Verlust |
| Bernstein | Verlust unter 5 % |
| Rot | 5 % Verlust oder mehr |

Fahre mit der Maus über die Pille für die Aufschlüsselung pro Ziel; klicke darauf, um die Einstellungskarte zu öffnen. Vor dem ersten Messwert zeigt die Pille `Loss …`.

## Installation

**dsh-market** — öffne *Plugins → Plugin-Marktplatz*, suche `dsh-netloss`, installiere es und lade das Fenster neu.

**CLI**

```sh
dsh plugin --profile <profile> add dsh-netloss
```

Starte den Host nach der Installation neu (oder warte auf das Hot-Reload).

Voraussetzungen: DeepSeek Harness ≥ `0.2.0-rc.1` und ein System-`ping`-Befehl. Windows, macOS und Linux werden unterstützt.

## Konfiguration

| Option | Beschreibung | Standard / Bereich |
| --- | --- | --- |
| Ziele | IP-Adressen oder Hostnamen, eines pro Zeile, bis zu 4 | `223.5.5.5`, `8.8.8.8` |
| Abtastintervall | Sekunden zwischen den Sondenrunden | 3 s; 1–60 s |
| Fenster | Anzahl der letzten Runden für die Verlustrate | 20; 1–200 |

- Voreinstellungen: Alibaba DNS (`223.5.5.5`), China + global (`223.5.5.5`, `8.8.8.8`) und das vom Host erkannte Standard-Gateway.
- Änderungen wirken sofort. **Auf Standardwerte zurücksetzen** stellt die eingebaute Konfiguration wieder her.
- Konfigurationsdatei: `~/.dsh/dsh-netloss.json` (oder `$DSH_HOME/dsh-netloss.json`).

## Funktionsweise

- Der Host ruft für jedes Ziel das System-`ping` auf (`-n 1 -w <timeout>` unter Windows, `-c 1 -W <seconds>` unter macOS und Linux). Eine Antwort zählt, wenn der Exit-Code 0 ist und die Ausgabe eine RTT von `<Zahl>ms` enthält.
- Jede Runde sondiert alle Ziele parallel mit 1,5 s Antwort-Timeout. Ein nicht erreichbares Ziel kann eine Runde etwas verlängern.
- Verlustrate = Runden ohne Antwort / Runden im Fenster. Jitter = mittlere absolute Differenz zwischen aufeinanderfolgenden erfolgreichen RTTs.
- **Nur ICMP.** Manche Netze filtern oder drosseln ICMP zu öffentlichen Resolvern – ein Ziel wie `8.8.8.8` kann ehrlich 100 % Verlust melden, während HTTPS einwandfrei funktioniert. Die Zahl misst die ICMP-Erreichbarkeit, nicht TCP. Behalte das Gateway oder einen lokalen Resolver als Referenz unter deinen Zielen.
- HTTP-Routen: `GET /plugins/dsh-netloss/api/status` und `POST /plugins/dsh-netloss/api/config` (erfordert den Header `x-dsh-netloss: 1`). Beide werden vom DSH-Webserver same-origin ausgeliefert.
- Nichts verlässt deinen Rechner: Das Plugin pingt nur die von dir konfigurierten Adressen und schreibt seine eigene Konfigurationsdatei.

## Entwicklung

```sh
node --check index.js && node --check client.js
```

| Datei | Aufgabe |
| --- | --- |
| `index.js` | Host-Seite: Sampler und HTTP-Routen. |
| `client.js` | Browser-Seite: Pille und Einstellungskarte, registriert im Slot `conversation.composer.dock`. Die Oberflächentexte folgen der DSH-Sprache (Chinesisch / Englisch, Browsersprache als Rückfall). |
| `cordis.patch.yml` | Bundle-Patch, der das Plugin in den Profil-Loader einfügt. |
| `locale/*.json` | Titel und Beschreibung des Plugins im Plugin-Manager. |
| `docs/DETAIL.md` | Designnotizen (Chinesisch). |

## Lizenz

[MIT](../../LICENSE) © pfeak
