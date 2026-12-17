# dsh-netloss

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md) · **Italiano**

Un indicatore della perdita di pacchetti in tempo reale sopra la casella di input di DeepSeek Harness.

dsh-netloss mantiene visibile la qualità della rete subito sopra il campo di input della chat: il processo host esegue il ping di sistema verso i tuoi target e la pagina mostra la percentuale di perdita e l'RTT medio del collegamento peggiore, aggiornati ogni pochi secondi. Fai clic sul pill per modificare target, intervallo di campionamento e finestra di media: le modifiche hanno effetto immediato e vengono salvate in `~/.dsh/dsh-netloss.json`.

## Funzionalità

- **Metriche in tempo reale** — per impostazione predefinita un probe ICMP per target ogni 3 secondi, con finestra scorrevole di 20 campioni.
- **Collegamento peggiore per primo** — il pill riporta la perdita più alta tra tutti i target, così un percorso degradato non viene mai nascosto dalla media.
- **Dettagli al passaggio del mouse** — perdita, latenza, jitter e conteggio di ricevuti/inviati per ogni target, più uno sparkline dei cicli recenti.
- **Clic per configurare** — target, intervallo di campionamento e finestra con preset pratici; le impostazioni vengono salvate e ripristinate al riavvio.
- **Piccolo e autosufficiente** — la parte host usa solo moduli nativi di Node.js; nessuna telemetria e nessuna richiesta a terzi.

## Anteprima

![Pill di perdita di pacchetti in tempo reale sopra il campo di chat](../../docs/images/en/pill.png)

![Al passaggio del mouse: perdita, latenza, jitter e sparkline per target](../../docs/images/en/details.png)

![Scheda impostazioni perdita di pacchetti: target, intervallo e finestra](../../docs/images/en/settings.png)

| Colore | Significato |
| --- | --- |
| Verde | 0% di perdita |
| Ambra | perdita inferiore al 5% |
| Rosso | 5% di perdita o più |

Passa il mouse sul pill per la suddivisione per target; fai clic per aprire la scheda delle impostazioni. Prima del primo campione il pill mostra `Loss …`.

## Installazione

**dsh-market** — apri *Plugins → Marketplace dei plugin*, cerca `dsh-netloss`, installa e ricarica la finestra.

**CLI**

```sh
dsh plugin --profile <profile> add dsh-netloss
```

Dopo l'installazione riavvia l'host (o attendi l'hot-reload).

Requisiti: DeepSeek Harness ≥ `0.2.0-rc.1` e il comando `ping` di sistema. Sono supportati Windows, macOS e Linux.

## Configurazione

| Opzione | Descrizione | Predefinito / intervallo |
| --- | --- | --- |
| Target | Indirizzi IP o nomi host, uno per riga, fino a 4 | `223.5.5.5`, `8.8.8.8` |
| Intervallo di campionamento | Secondi tra un ciclo di probe e l'altro | 3 s; 1–60 s |
| Finestra | Numero di cicli recenti per il calcolo della perdita | 20; 1–200 |

- Preset: Alibaba DNS (`223.5.5.5`), Cina + globale (`223.5.5.5`, `8.8.8.8`) e il gateway predefinito rilevato dall'host.
- Le modifiche hanno effetto immediato. **Ripristina predefiniti** riporta la configurazione integrata.
- File di configurazione: `~/.dsh/dsh-netloss.json` (oppure `$DSH_HOME/dsh-netloss.json`).

## Come funziona

- L'host esegue il `ping` di sistema (`-n 1 -w <timeout>` su Windows, `-c 1 -W <seconds>` su macOS e Linux) per ogni target. Una risposta vale se il codice di uscita è 0 e l'output contiene un RTT `<numero>ms`.
- Ogni ciclo esegue il probe di tutti i target in parallelo con un timeout di risposta di 1,5 s. Un target irraggiungibile può allungare leggermente il ciclo.
- Perdita = cicli senza risposta / cicli nella finestra. Jitter = media delle differenze assolute tra RTT riusciti consecutivi.
- **Solo ICMP.** Alcune reti filtrano o limitano ICMP verso i resolver pubblici: un target come `8.8.8.8` può mostrare onestamente il 100% di perdita mentre HTTPS funziona regolarmente. Il numero misura la raggiungibilità ICMP, non TCP. Mantieni il gateway o un resolver locale tra i target come riferimento.
- Rotte HTTP: `GET /plugins/dsh-netloss/api/status` e `POST /plugins/dsh-netloss/api/config` (richiede l'header `x-dsh-netloss: 1`). Entrambe sono servite same-origin dal server web di DSH.
- Nessun dato lascia la tua macchina: il plugin esegue il ping solo degli indirizzi configurati e scrive il proprio file di configurazione.

## Sviluppo

```sh
node --check index.js && node --check client.js
```

| File | Ruolo |
| --- | --- |
| `index.js` | Parte host: campionatore e rotte HTTP. |
| `client.js` | Parte browser: pill e scheda impostazioni, registrati nello slot `conversation.composer.dock`. I testi dell'interfaccia seguono la lingua di DSH (cinese / inglese, lingua del browser come fallback). |
| `cordis.patch.yml` | Patch del bundle che inserisce il plugin nel loader del profilo. |
| `locale/*.json` | Titolo e descrizione del plugin nel gestore plugin. |
| `docs/DETAIL.md` | Note di design (in cinese). |

## Licenza

[MIT](../../LICENSE) © pfeak
