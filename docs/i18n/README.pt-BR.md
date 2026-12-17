# dsh-netloss

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Português (Brasil)** · [Русский](README.ru.md) · [Italiano](README.it.md)

Um indicador de perda de pacotes em tempo real acima da caixa de entrada do DeepSeek Harness.

dsh-netloss mantém a qualidade da sua rede visível logo acima do campo de entrada do chat: o processo host sonda os alvos com o `ping` do sistema e a página mostra a taxa de perda e a RTT média do pior link, atualizadas a cada poucos segundos. Clique no indicador para editar alvos, intervalo de amostragem e janela de média — as alterações entram em vigor na hora e são salvas em `~/.dsh/dsh-netloss.json`.

## Recursos

- **Métricas ao vivo** — uma sonda ICMP por alvo a cada 3 segundos por padrão, com janela móvel de 20 amostras.
- **Pior link primeiro** — o indicador mostra a maior perda entre todos os alvos, então um caminho degradado nunca fica escondido pela média.
- **Detalhes ao passar o mouse** — perda, latência, jitter e contagem de recebidos / enviados por alvo, além de um gráfico dos ciclos recentes.
- **Clique para configurar** — alvos, intervalo de amostragem e janela, com predefinições práticas; as configurações são salvas e restauradas ao reiniciar.
- **Leve e autossuficiente** — a parte host usa apenas módulos nativos do Node.js; sem telemetria nem requisições a terceiros.

## Prévia

![Indicador de perda de pacotes ao vivo acima da caixa de chat](../../docs/images/en/pill.png)

![Ao passar o mouse: perda, latência, jitter e gráfico por alvo](../../docs/images/en/details.png)

![Cartão de configuração de perda de pacotes: alvos, intervalo e janela](../../docs/images/en/settings.png)

| Cor | Significado |
| --- | --- |
| Verde | 0% de perda |
| Âmbar | perda abaixo de 5% |
| Vermelho | perda de 5% ou mais |

Passe o mouse sobre o indicador para ver o detalhamento por alvo; clique para abrir o cartão de configuração. Antes de a primeira amostra terminar, o indicador mostra `Loss …`.

## Instalação

**dsh-market** — abra *Plugins → Mercado de plugins*, pesquise `dsh-netloss`, instale e recarregue a janela.

**CLI**

```sh
dsh plugin --profile <profile> add dsh-netloss
```

Reinicie o host (ou aguarde o hot-reload) após a instalação.

Requisitos: DeepSeek Harness ≥ `0.2.0-rc.1` e o comando `ping` do sistema. Windows, macOS e Linux são suportados.

## Configuração

| Opção | Descrição | Padrão / faixa |
| --- | --- | --- |
| Alvos | Endereços IP ou nomes de host, um por linha, até 4 | `223.5.5.5`, `8.8.8.8` |
| Intervalo de amostragem | Segundos entre ciclos de sondagem | 3 s; 1–60 s |
| Janela | Número de ciclos recentes usados na taxa de perda | 20; 1–200 |

- Predefinições: Alibaba DNS (`223.5.5.5`), China + global (`223.5.5.5`, `8.8.8.8`) e o gateway padrão detectado pelo host.
- As alterações entram em vigor imediatamente. **Restaurar padrões** recupera a configuração interna.
- Arquivo de configuração: `~/.dsh/dsh-netloss.json` (ou `$DSH_HOME/dsh-netloss.json`).

## Como funciona

- O host chama o `ping` do sistema (`-n 1 -w <timeout>` no Windows, `-c 1 -W <seconds>` no macOS e Linux) para cada alvo. Uma resposta conta quando o código de saída é 0 e a saída contém uma RTT `<número>ms`.
- Cada ciclo sonda todos os alvos em paralelo com timeout de resposta de 1,5 s. Um alvo inalcançável pode alongar um pouco o ciclo.
- Taxa de perda = ciclos sem resposta / ciclos na janela. Jitter = média das diferenças absolutas entre RTTs bem-sucedidos consecutivos.
- **Somente ICMP.** Algumas redes filtram ou limitam ICMP para resolvedores públicos — um alvo como `8.8.8.8` pode mostrar honestamente 100% de perda enquanto HTTPS funciona normalmente. Esse número mede a alcançabilidade ICMP, não TCP. Mantenha o gateway ou um resolvedor local entre os alvos como referência.
- Rotas HTTP: `GET /plugins/dsh-netloss/api/status` e `POST /plugins/dsh-netloss/api/config` (requer o cabeçalho `x-dsh-netloss: 1`). Ambas são servidas na mesma origem pelo servidor web do DSH.
- Nada sai da sua máquina: o plugin apenas faz ping nos endereços que você configurar e grava seu próprio arquivo de configuração.

## Desenvolvimento

```sh
node --check index.js && node --check client.js
```

| Arquivo | Papel |
| --- | --- |
| `index.js` | Parte host: amostrador e rotas HTTP. |
| `client.js` | Parte navegador: indicador e cartão de configuração, registrados no slot `conversation.composer.dock`. Os textos da interface seguem o idioma do DSH (chinês / inglês, idioma do navegador como alternativa). |
| `cordis.patch.yml` | Patch do bundle que insere o plugin no loader do perfil. |
| `locale/*.json` | Título e descrição do plugin exibidos no gerenciador de plugins. |
| `docs/DETAIL.md` | Notas de design (chinês). |

## Licença

[MIT](../../LICENSE) © pfeak
