# dsh-netloss

**English** · [简体中文](docs/i18n/README.zh-CN.md) · [日本語](docs/i18n/README.ja.md) · [한국어](docs/i18n/README.ko.md) · [Español](docs/i18n/README.es.md) · [Français](docs/i18n/README.fr.md) · [Deutsch](docs/i18n/README.de.md) · [Português (Brasil)](docs/i18n/README.pt-BR.md) · [Русский](docs/i18n/README.ru.md) · [Italiano](docs/i18n/README.it.md)

A real-time packet-loss pill above the chat composer for DeepSeek Harness.

dsh-netloss keeps your current network quality visible right above the chat input: the host process probes your targets with the system `ping`, and the page shows the worst link's packet-loss rate and average RTT, refreshed every few seconds. Click the pill to edit targets, sampling interval and averaging window — changes apply immediately and persist to `~/.dsh/dsh-netloss.json`.

## Features

- **Live metrics** — one ICMP probe per target every 3 seconds by default, with a 20-sample sliding window.
- **Worst link first** — the pill reports the highest loss across your targets, so one degraded path is never averaged away.
- **Details on hover** — per-target loss, latency, jitter and received / sent counts, plus a sparkline of recent rounds.
- **Click to configure** — targets, sampling interval and window, with handy presets; settings are saved and restored on restart.
- **Small and self-contained** — the host half only uses Node.js built-ins; no telemetry and no third-party requests.

## Preview

![Live packet-loss pill above the chat composer](docs/images/en/pill.png)

![Per-target loss, latency, jitter and sparkline on hover](docs/images/en/details.png)

![Packet-loss settings card with targets, interval and window](docs/images/en/settings.png)

| Colour | Meaning |
| --- | --- |
| Green | 0% loss |
| Amber | some loss, below 5% |
| Red | 5% or more loss |

Hover the pill for the per-target breakdown; click it to open the settings card. Before the first sample completes the pill shows `Loss …`.

## Install

**dsh-market** — open *Plugins → Plugin marketplace*, search for `dsh-netloss`, install and reload the window.

**CLI**

```sh
dsh plugin --profile <profile> add dsh-netloss
```

Restart the host (or let it hot-reload) after installation.

Requirements: DeepSeek Harness ≥ `0.2.0-rc.1` and a system `ping` command. Windows, macOS and Linux are supported.

## Configuration

| Option | Description | Default / range |
| --- | --- | --- |
| Targets | IP addresses or host names, one per line, up to 4 | `223.5.5.5`, `8.8.8.8` |
| Sampling interval | Seconds between probe rounds | 3 s; 1–60 s |
| Window | Number of recent rounds used for the loss rate | 20; 1–200 |

- Presets: Alibaba DNS (`223.5.5.5`), China + global (`223.5.5.5`, `8.8.8.8`) and the host-detected default gateway.
- Changes apply immediately. **Reset to defaults** restores the built-in configuration.
- Configuration file: `~/.dsh/dsh-netloss.json` (or `$DSH_HOME/dsh-netloss.json`).

## How it works

- The host calls the system `ping` (`-n 1 -w <timeout>` on Windows, `-c 1 -W <seconds>` on macOS and Linux) for every target. A reply counts when the exit code is 0 and the output contains a `<number>ms` RTT.
- Each round probes all targets in parallel with a 1.5 s reply timeout. An unreachable target can make a round last a little longer.
- Loss rate = rounds without a reply / rounds in the window. Jitter = mean absolute difference between consecutive successful RTTs.
- **ICMP only.** Some networks filter or rate-limit ICMP towards public resolvers — a target such as `8.8.8.8` can honestly report 100% loss while HTTPS still works fine. That number measures ICMP reachability, not TCP. Keep the gateway or a local resolver among your targets as a reference.
- HTTP routes: `GET /plugins/dsh-netloss/api/status` and `POST /plugins/dsh-netloss/api/config` (requires the `x-dsh-netloss: 1` header). Both are served from the same origin by the DSH web server.
- Nothing leaves your machine: the plugin only pings the addresses you configure and writes its own configuration file.

## Development

```sh
node --check index.js && node --check client.js
```

| File | Role |
| --- | --- |
| `index.js` | Host half: sampler and HTTP routes. |
| `client.js` | Browser half: pill and settings card, registered on the `conversation.composer.dock` slot. UI copy follows the DSH locale (Chinese / English, browser language as fallback). |
| `cordis.patch.yml` | Bundle patch that inserts the plugin into the profile loader. |
| `locale/*.json` | Plugin title and description shown in the plugin manager. |
| `docs/DETAIL.md` | Design notes (Chinese). |

## License

[MIT](LICENSE) © pfeak
