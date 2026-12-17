# dsh-netloss

[English](#english) | 中文

在 DeepSeek Harness 的对话输入框上方挂一个**实时丢包率**胶囊：宿主进程用系统 `ping` 采样，
页面每几秒刷新一次丢包率与平均延迟；点一下就能改采样地址、间隔和统计窗口，配置写入
`~/.dsh/dsh-netloss.json`，重启后仍在。

## 它解决什么

AI 平台的流式响应中断、转圈、超时，很多时候不是服务端挂了，而是**本地网络在丢包**。
但"现在到底丢不丢包"这件事，在浏览器里看不到、在 DSH 里也没有指标。这个挂件把它变成
常驻的一行数字，附带网关探测，出问题能立刻区分「网络问题」还是「模型问题」。

## 显示

```
● 丢包 12%  ·  38ms  ·  223.5.5.5
```

- 绿点 = 0%，黄点 = 有丢包但 < 40%，红点 = ≥ 40% 或全部目标不可达
- 数字是「最差的那条链路」：任一目标丢包，挂件就报它（宁可报警，不粉饰）
- 无数据/首轮未完成时显示「采样中」

## 安装

### 通过 dsh-market（推荐）

在 **插件 → 插件市场** 里搜 `dsh-netloss`，点安装，按提示刷新页面。

### 命令行

```sh
dsh plugin --profile <你的 profile> add dsh-netloss
```

装完重启宿主（或让它热加载）。

## 配置

点挂件上的胶囊即可展开配置卡片：

| 项 | 说明 | 范围 |
| --- | --- | --- |
| 采样目标 | 每行一个 IP/域名，最多 4 个 | 默认 `223.5.5.5`、`1.1.1.1` |
| 采样间隔 | 每轮采样间隔 | 1–60 秒，默认 3 秒 |
| 统计窗口 | 保留最近多少轮算丢包率 | 1–200，默认 20 |

- 预设：阿里 DNS / 国内+国际 / 当前网关（网关由宿主自动探测，也可在卡片里一键填入）
- 保存即生效，无需重启；「恢复默认」清回内置配置
- 配置文件：`~/.dsh/dsh-netloss.json`（或 `$DSH_HOME/dsh-netloss.json`）

## 原理与边界

- 宿主侧 `child_process` 调系统 `ping`（Windows `-n`/`-w`，macOS/Linux `-c`/`-W`），不经浏览器，
  所以不受页面 CORS / 混合内容限制
- 单个目标超时 1.5 秒，一轮内并行探测；不可达目标会让该轮耗时变长（正常现象）
- **显示的是 ICMP 可达性**：某些网络会屏蔽到公共 DNS 的 ICMP（例如部分线路到 `1.1.1.1` 常年 100%），
  这时的 100% 是真实测量结果，不代表你的 TCP/HTTPS 也断了。建议至少留一个「网关」或本地运营商 DNS 作参照
- 不联网、不上报、不写日志文件；只读本机网络与自己的配置文件

## 开发

```sh
node --check index.js && node --check client.js
```

- `index.js`：宿主半 —— 采样器、`/plugins/dsh-netloss/api/status`、`.../config` 路由
- `client.js`：客户端半 —— `conversation.composer.dock` 槽位里的胶囊 + 配置卡片
- `cordis.patch.yml`：把 `dsh-netloss` 这一行插进 profile 的 loader

## License

MIT

---

## English

A resident packet-loss pill above the chat composer for DeepSeek Harness. The host samples
targets with the system `ping`; the page shows loss rate and average RTT every few seconds.
Click the pill to edit targets, interval and window; settings persist to
`~/.dsh/dsh-netloss.json`.

- Worst-link reporting: any target losing packets raises the number, so a degraded path is
  never averaged away.
- ICMP caveat: networks that filter ICMP to public resolvers show a genuine 100% to that
  target; keep the gateway or a local resolver as a reference.
- No telemetry, no network calls of its own: it only pings the addresses you configure.

Install: `dsh plugin --profile <profile> add dsh-netloss`, or search it in **Plugins → Market**.

MIT licensed.
