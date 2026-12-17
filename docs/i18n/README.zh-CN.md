# dsh-netloss

[English](../../README.md) · **简体中文** · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md) · [Italiano](README.it.md)

DeepSeek Harness 对话输入框上方的实时丢包率胶囊。

dsh-netloss 把当前网络质量浓缩成一枚常驻在输入框上方的小指标：宿主进程用系统 `ping` 探测你选定的目标，页面每隔几秒刷新一次最差链路的丢包率与平均 RTT。点击胶囊即可修改目标、采样间隔与统计窗口 —— 保存后立即生效，并持久化到 `~/.dsh/dsh-netloss.json`。

## 特性

- **实时指标**：默认每 3 秒对每个目标做一次 ICMP 探测，按最近 20 个样本的滑动窗口统计。
- **最差链路优先**：胶囊报告所有目标中最高的丢包率，一条劣化链路不会被平均值掩盖。
- **悬停看明细**：每个目标的丢包率、延迟、抖动、收发包数，以及最近若干轮的条形图。
- **点击即可配置**：目标、采样间隔、统计窗口，内置常用预设；保存即生效，重启后自动恢复。
- **小巧自包含**：宿主半只用 Node.js 内置模块；没有遥测，也不访问任何第三方服务。

## 预览

![对话输入框上方的实时丢包率胶囊](../../docs/images/zh/pill.png)

![悬停查看每个目标的丢包率、延迟、抖动与近期条形图](../../docs/images/zh/details.png)

![丢包探测设置卡片：目标、采样间隔与统计窗口](../../docs/images/zh/settings.png)

| 颜色 | 含义 |
| --- | --- |
| 绿色 | 丢包率 0% |
| 琥珀色 | 有丢包，但低于 5% |
| 红色 | 丢包率 5% 及以上 |

鼠标悬停在胶囊上可查看每个目标的明细；点击胶囊打开配置卡片。首轮采样尚未完成时，胶囊显示 `丢包 …`。

## 安装

**dsh-market** —— 打开 *插件 → 插件市场*，搜索 `dsh-netloss`，安装后刷新页面。

**命令行**

```sh
dsh plugin --profile <profile> add dsh-netloss
```

安装完成后重启宿主（或等待其热加载）。

环境要求：DeepSeek Harness ≥ `0.2.0-rc.1`，系统提供 `ping` 命令。支持 Windows、macOS 与 Linux。

## 配置

| 项 | 说明 | 默认值 / 范围 |
| --- | --- | --- |
| 采样目标 | IP 地址或主机名，每行一个，最多 4 个 | `223.5.5.5`、`8.8.8.8` |
| 采样间隔 | 两轮探测之间的秒数 | 3 秒；1–60 秒 |
| 统计窗口 | 用最近多少轮计算丢包率 | 20；1–200 |

- 预设：阿里 DNS（`223.5.5.5`）、国内+国际（`223.5.5.5`、`8.8.8.8`）、宿主自动探测的默认网关。
- 保存后立即生效；**恢复默认** 会还原内置配置。
- 配置文件：`~/.dsh/dsh-netloss.json`（或 `$DSH_HOME/dsh-netloss.json`）。

## 工作原理

- 宿主对每个目标调用系统 `ping`（Windows 为 `-n 1 -w <超时>`，macOS 与 Linux 为 `-c 1 -W <秒数>`）。退出码为 0 且输出包含 `<数字>ms` 的 RTT 时才记为收到回包。
- 每轮探测会并行探测所有目标，单次回包超时 1.5 秒；遇到不可达目标时一轮耗时会略长。
- 丢包率 = 窗口内未回包的轮数 / 窗口内总轮数；抖动 = 相邻两次成功 RTT 的绝对差的平均值。
- **只测 ICMP。** 部分网络会对发往公共 DNS 的 ICMP 限速或过滤——例如 `8.8.8.8` 可能如实显示 100% 丢包，而 HTTPS 仍能正常访问。这个数字反映的是 ICMP 可达性，不代表 TCP。建议在目标里保留网关或本地 DNS 作为参照。
- HTTP 路由：`GET /plugins/dsh-netloss/api/status` 与 `POST /plugins/dsh-netloss/api/config`（需携带 `x-dsh-netloss: 1` 请求头）。两者由 DSH Web 服务同源提供。
- 数据不出本机：插件只 ping 你配置的地址，并写入自己的配置文件。

## 开发

```sh
node --check index.js && node --check client.js
```

| 文件 | 作用 |
| --- | --- |
| `index.js` | 宿主半：采样器与 HTTP 路由。 |
| `client.js` | 浏览器半：胶囊与配置卡片，注册在 `conversation.composer.dock` 槽位。界面文案跟随 DSH 界面语言（中文 / English，取不到时用浏览器语言兜底）。 |
| `cordis.patch.yml` | 将插件插入 profile loader 的 bundle 补丁。 |
| `locale/*.json` | 插件管理器中展示的标题与描述。 |
| `docs/DETAIL.md` | 设计说明（中文）。 |

## 许可证

[MIT](../../LICENSE) © pfeak
