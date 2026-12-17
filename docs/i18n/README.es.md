# dsh-netloss

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **Español** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md) · [Italiano](README.it.md)

Una insignia de pérdida de paquetes en tiempo real sobre el cuadro de chat de DeepSeek Harness.

dsh-netloss mantiene la calidad de tu red actual visible justo encima del campo de entrada del chat: el proceso anfitrión sondea tus objetivos con el `ping` del sistema y la página muestra la tasa de pérdida y el RTT medio del enlace peor, actualizados cada pocos segundos. Haz clic en la insignia para editar los objetivos, el intervalo de muestreo y la ventana de promedio: los cambios se aplican al instante y se guardan en `~/.dsh/dsh-netloss.json`.

## Características

- **Métricas en vivo** — un sondeo ICMP por objetivo cada 3 segundos por defecto, con una ventana deslizante de 20 muestras.
- **Primero el peor enlace** — la insignia informa de la mayor pérdida entre todos los objetivos, así un enlace degradado nunca queda oculto por el promedio.
- **Detalles al pasar el ratón** — pérdida, latencia, jitter y recuento de recibidos/enviados por objetivo, además de un minigráfico de los últimos sondeos.
- **Haz clic para configurar** — objetivos, intervalo de muestreo y ventana, con ajustes predefinidos cómodos; la configuración se guarda y se restaura al reiniciar.
- **Pequeño y autocontenido** — la parte anfitriona solo usa los módulos integrados de Node.js; sin telemetría ni peticiones a terceros.

## Vista previa

![Indicador de pérdida de paquetes en vivo sobre la caja de chat](../../docs/images/en/pill.png)

![Al pasar el cursor: pérdida, latencia, jitter y gráfico por objetivo](../../docs/images/en/details.png)

![Tarjeta de ajustes de pérdida de paquetes: objetivos, intervalo y ventana](../../docs/images/en/settings.png)

| Color | Significado |
| --- | --- |
| Verde | 0% de pérdida |
| Ámbar | pérdida inferior al 5% |
| Rojo | pérdida del 5% o más |

Pasa el ratón por la insignia para ver el desglose por objetivo; haz clic para abrir la tarjeta de configuración. Antes de completarse la primera muestra la insignia muestra `Loss …`.

## Instalación

**dsh-market** — abre *Plugins → Mercado de plugins*, busca `dsh-netloss`, instálalo y recarga la ventana.

**CLI**

```sh
dsh plugin --profile <profile> add dsh-netloss
```

Reinicia el anfitrión (o espera a que se recargue en caliente) después de la instalación.

Requisitos: DeepSeek Harness ≥ `0.2.0-rc.1` y el comando `ping` del sistema. Compatible con Windows, macOS y Linux.

## Configuración

| Opción | Descripción | Valor predeterminado / rango |
| --- | --- | --- |
| Objetivos | Direcciones IP o nombres de host, uno por línea, hasta 4 | `223.5.5.5`, `8.8.8.8` |
| Intervalo de muestreo | Segundos entre rondas de sondeo | 3 s; 1–60 s |
| Ventana | Número de rondas recientes usadas para la tasa de pérdida | 20; 1–200 |

- Ajustes predefinidos: Alibaba DNS (`223.5.5.5`), China + global (`223.5.5.5`, `8.8.8.8`) y la puerta de enlace predeterminada detectada por el anfitrión.
- Los cambios se aplican de inmediato. **Restablecer valores predeterminados** restaura la configuración integrada.
- Archivo de configuración: `~/.dsh/dsh-netloss.json` (o `$DSH_HOME/dsh-netloss.json`).

## Cómo funciona

- El anfitrión ejecuta el `ping` del sistema (`-n 1 -w <timeout>` en Windows, `-c 1 -W <seconds>` en macOS y Linux) para cada objetivo. Una respuesta cuenta cuando el código de salida es 0 y la salida contiene un RTT `<número>ms`.
- Cada ronda sondea todos los objetivos en paralelo con un tiempo de espera de respuesta de 1,5 s. Un objetivo inalcanzable puede alargar ligeramente una ronda.
- Tasa de pérdida = rondas sin respuesta / rondas en la ventana. Jitter = media de la diferencia absoluta entre RTT consecutivos correctos.
- **Solo ICMP.** Algunas redes filtran o limitan el ICMP hacia resolutores públicos; por ejemplo, `8.8.8.8` puede informar con veracidad de un 100% de pérdida mientras HTTPS funciona sin problema. Ese número mide la alcanzabilidad ICMP, no TCP. Mantén la puerta de enlace o un resolutor local entre tus objetivos como referencia.
- Rutas HTTP: `GET /plugins/dsh-netloss/api/status` y `POST /plugins/dsh-netloss/api/config` (requiere la cabecera `x-dsh-netloss: 1`). Ambas las sirve el servidor web de DSH en el mismo origen.
- Nada sale de tu máquina: el plugin solo hace ping a las direcciones que configuras y escribe su propio archivo de configuración.

## Desarrollo

```sh
node --check index.js && node --check client.js
```

| Archivo | Función |
| --- | --- |
| `index.js` | Parte anfitriona: muestreador y rutas HTTP. |
| `client.js` | Parte navegador: insignia y tarjeta de configuración, registradas en el slot `conversation.composer.dock`. El texto de la interfaz sigue el idioma de DSH (chino / inglés; si no está disponible, el idioma del navegador). |
| `cordis.patch.yml` | Parche del bundle que inserta el plugin en el loader del perfil. |
| `locale/*.json` | Título y descripción del plugin que muestra el gestor de plugins. |
| `docs/DETAIL.md` | Notas de diseño (chino). |

## Licencia

[MIT](../../LICENSE) © pfeak
