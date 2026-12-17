/**
 * dsh-netloss — 宿主半（Host half）。
 *
 * 职责：
 * 1. 用系统 ping 对若干目标做单包 ICMP 探测，按滑动窗口统计丢包率 / 延迟 / 抖动；
 * 2. 把结果以 JSON 暴露到 `/plugins/dsh-netloss/api`，供浏览器半轮询。
 *
 * 设计要点：
 * - 只依赖 node:child_process，不需要管理员权限、不引第三方包；
 * - 用 ping 的**退出码**判定成功与否（0=有回包），避免中文/英文输出差异带来的解析问题；
 * - 延迟用 `\d+ms` 正则提取，中英文输出里都成立（"时间=12ms" / "time=12ms"）；
 * - 定时器 unref()，不阻止宿主退出；重复 tick 用 busy 标记防抖。
 */

import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** 本插件独占的路由前缀（与 client.js 中的 API 前缀必须一致）。 */
const ROUTE = '/plugins/dsh-netloss/api'
/** 改动配置必须携带的自定义头，挡住跨站表单式 POST。 */
const CSRF_HEADER = 'x-dsh-netloss'

const DEFAULTS = {
  /** 默认探测目标：阿里公共 DNS + Google Public DNS（一个近、一个远）。 */
  targets: ['223.5.5.5', '8.8.8.8'],
  /** 采样间隔（毫秒）。 */
  intervalMs: 3000,
  /** 滑动窗口内的样本数，丢包率按窗口统计。 */
  windowSize: 20,
  /** 单次 ping 等待回包的超时（毫秒）。 */
  timeoutMs: 1500,
}

const TARGET_LIMIT = 4
const TARGET_PATTERN = /^[0-9A-Za-z](?:[0-9A-Za-z.:_-]{0,62}[0-9A-Za-z])?$/

/** 统一把任意异常/错误对象转成可读字符串。 */
function describe(error) {
  if (error instanceof Error) return error.message
  return String(error)
}

/** 数值夹逼，防止配置被设成 0 或极端值。 */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

/** 校验一个探测目标是否合法（IP 或主机名，禁止空白与 shell 元字符）。 */
function isProbeTarget(value) {
  return typeof value === 'string' && TARGET_PATTERN.test(value)
}

/**
 * 对单个目标发一个 ICMP 包。
 * @param {string} target 目标地址/主机名。
 * @param {number} timeoutMs 等待回包的超时毫秒数。
 * @returns {Promise<{ok: boolean, rtt: number|null, code?: number, error?: string}>}
 */
function pingOnce(target, timeoutMs) {
  return new Promise((resolve) => {
    const win = process.platform === 'win32'
    const args = win
      ? ['-n', '1', '-w', String(timeoutMs), target]
      : ['-c', '1', '-W', String(Math.max(1, Math.ceil(timeoutMs / 1000))), target]

    let child
    try {
      child = spawn(win ? 'ping.exe' : 'ping', args, { windowsHide: true })
    } catch (error) {
      resolve({ ok: false, rtt: null, error: describe(error) })
      return
    }

    let out = ''
    let settled = false

    const land = (value) => {
      if (settled) return
      settled = true
      clearTimeout(guard)
      resolve(value)
      try {
        child.kill()
      } catch {
        /* 进程可能已自行退出 */
      }
    }

    const guard = setTimeout(() => land({ ok: false, rtt: null, error: 'probe timeout' }), timeoutMs + 1200)

    child.stdout.on('data', (chunk) => {
      // latin1 解码保留 ASCII 数字与 "ms"，GBK 中文变成高位字符但无碍解析
      if (out.length < 8192) out += chunk.toString('latin1')
    })
    child.stderr.on('data', () => {})
    child.on('error', (error) => land({ ok: false, rtt: null, error: describe(error) }))
    child.on('close', (code) => {
      const match = /([\d.]+)\s*ms/i.exec(out)
      const rtt = match ? Number(match[1]) : null
      land({
        ok: code === 0 && Number.isFinite(rtt),
        rtt: Number.isFinite(rtt) ? rtt : null,
        code,
      })
    })
  })
}

/** 配置落盘位置：优先 $DSH_HOME，退回 ~/.dsh。 */
function configPath() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  return path.join(home, 'dsh-netloss.json')
}

/** 读回上次保存的配置；文件缺失/损坏一律当没有。 */
function loadPersistedConfig() {
  try {
    return sanitizePatch(JSON.parse(fs.readFileSync(configPath(), 'utf8')))
  } catch {
    return null
  }
}

/**
 * 写盘；成功返回 null，失败返回错误文本（不抛，插件不该因为写不了配置而崩）。
 * @param {object} config 完整配置。
 */
function savePersistedConfig(config) {
  try {
    const file = configPath()
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`, 'utf8')
    return null
  } catch (error) {
    return describe(error)
  }
}

/** 只挑出合法字段的配置补丁（HTTP 入参与磁盘内容共用同一套校验）。 */
function sanitizePatch(patch) {
  const out = {}
  if (Array.isArray(patch?.targets)) {
    const cleaned = patch.targets
      .map((value) => String(value ?? '').trim())
      .filter(isProbeTarget)
      .slice(0, TARGET_LIMIT)
    if (cleaned.length > 0) out.targets = [...new Set(cleaned)]
  }
  const intervalMs = Number(patch?.intervalMs)
  if (Number.isFinite(intervalMs)) out.intervalMs = clamp(Math.round(intervalMs), 1000, 60000)
  const windowSize = Number(patch?.windowSize)
  if (Number.isFinite(windowSize)) out.windowSize = clamp(Math.round(windowSize), 1, 200)
  const timeoutMs = Number(patch?.timeoutMs)
  if (Number.isFinite(timeoutMs)) out.timeoutMs = clamp(Math.round(timeoutMs), 200, 5000)
  return out
}

/** 默认网关缓存：60 秒内复用，避免每次状态轮询都起子进程。 */
let gatewayCache = { value: null, at: 0 }

/**
 * 探测默认网关——它最能反映「本机到路由器」这段（WiFi 丢包最先在这里露头）。
 * 只用 ASCII 输出解析（Windows 用 `route print -4`、POSIX 用 `ip route show default`），
 * 不依赖 ipconfig 的本地化文本。
 */
function defaultGateway() {
  const now = Date.now()
  if (now - gatewayCache.at < 60000) return gatewayCache.value
  let value = null
  try {
    const win = process.platform === 'win32'
    const probe = spawnSync(win ? 'route.exe' : 'ip', win ? ['print', '-4'] : ['route', 'show', 'default'], {
      windowsHide: true,
      timeout: 4000,
      encoding: 'utf8',
    })
    const text = String(probe.stdout ?? '')
    const match = win
      ? /^\s*0\.0\.0\.0\s+0\.0\.0\.0\s+(\d{1,3}(?:\.\d{1,3}){3})/m.exec(text)
      : /default\s+via\s+(\d{1,3}(?:\.\d{1,3}){3})/.exec(text)
    if (match && isProbeTarget(match[1]) && match[1] !== '0.0.0.0') value = match[1]
  } catch {
    value = null
  }
  gatewayCache = { value, at: now }
  return value
}

/** 单个目标的窗口统计。 */
function summarize(target, ring) {
  const sent = ring.length
  const samples = ring.filter((point) => point.ok && Number.isFinite(point.rtt))
  const recv = samples.length
  const lossPct = sent === 0 ? 0 : Number((((sent - recv) / sent) * 100).toFixed(1))

  let avg = null
  let min = null
  let max = null
  let jitter = null
  if (recv > 0) {
    const values = samples.map((point) => point.rtt)
    const sum = values.reduce((acc, value) => acc + value, 0)
    avg = Number((sum / values.length).toFixed(1))
    min = Math.min(...values)
    max = Math.max(...values)
    if (values.length > 1) {
      let spread = 0
      for (let i = 1; i < values.length; i += 1) spread += Math.abs(values[i] - values[i - 1])
      jitter = Number((spread / (values.length - 1)).toFixed(1))
    } else {
      jitter = 0
    }
  }

  const last = ring.length > 0 ? ring[ring.length - 1] : null

  return {
    target,
    sent,
    recv,
    lossPct,
    last: last && last.ok ? last.rtt : null,
    avg,
    min,
    max,
    jitter,
    error: last && !last.ok ? last.error ?? 'no reply' : null,
    // 给前端画条形图：null 表示该次丢包
    history: ring.map((point) => (point.ok ? point.rtt : null)),
  }
}

/** ICMP 采样器：持有一个或多个目标的滑动窗口。 */
class Sampler {
  constructor(logger) {
    this.logger = logger
    this.config = {
      targets: [...DEFAULTS.targets],
      intervalMs: DEFAULTS.intervalMs,
      windowSize: DEFAULTS.windowSize,
      timeoutMs: DEFAULTS.timeoutMs,
    }
    /** @type {Map<string, Array<{t: number, ok: boolean, rtt: number|null, error: string|null}>>} */
    this.rings = new Map()
    this.timer = null
    this.busy = false
    this.sampledAt = 0
    this.lastError = null
    this.totalSamples = 0
  }

  ensureRing(target) {
    let ring = this.rings.get(target)
    if (!ring) {
      ring = []
      this.rings.set(target, ring)
    }
    return ring
  }

  resetTargets(targets) {
    const keep = new Set(targets)
    for (const key of [...this.rings.keys()]) {
      if (!keep.has(key)) this.rings.delete(key)
    }
    for (const target of targets) this.ensureRing(target)
  }

  /**
   * 合并一次配置补丁；返回实际生效的配置。
   * @param {object} patch 允许 targets / intervalMs / windowSize / timeoutMs。
   */
  configure(patch) {
    const clean = sanitizePatch(patch)
    const next = { ...this.config, ...clean }
    const restart =
      this.timer !== null &&
      (next.intervalMs !== this.config.intervalMs || clean.targets !== undefined)

    this.config = next
    this.resetTargets(next.targets)
    if (restart) {
      this.stop()
      this.start()
    }
    return { ...this.config }
  }

  start() {
    if (this.timer) return
    this.resetTargets(this.config.targets)
    this.timer = setInterval(() => {
      void this.sample()
    }, this.config.intervalMs)
    // 不阻止宿主退出
    if (typeof this.timer.unref === 'function') this.timer.unref()
    void this.sample()
  }

  stop() {
    if (!this.timer) return
    clearInterval(this.timer)
    this.timer = null
  }

  /** 采一轮：并发探测所有目标，然后各自进窗口。 */
  async sample() {
    if (this.busy) return
    this.busy = true
    const startedAt = Date.now()
    try {
      const { targets, windowSize, timeoutMs } = this.config
      const results = await Promise.all(
        targets.map(async (target) => ({ target, result: await pingOnce(target, timeoutMs) })),
      )
      for (const { target, result } of results) {
        const ring = this.ensureRing(target)
        ring.push({
          t: startedAt,
          ok: result.ok,
          rtt: result.rtt,
          error: result.ok ? null : result.error ?? 'no reply',
        })
        if (ring.length > windowSize) ring.splice(0, ring.length - windowSize)
      }
      this.sampledAt = startedAt
      this.totalSamples += 1
      this.lastError = null
    } catch (error) {
      this.lastError = describe(error)
      this.logger?.warn?.(`dsh-netloss: sample failed: ${this.lastError}`)
    } finally {
      this.busy = false
    }
  }

  /** 汇总快照，路由直接返回它。 */
  snapshot() {
    const rows = this.config.targets.map((target) => summarize(target, this.rings.get(target) ?? []))
    let worst = null
    for (const row of rows) {
      if (worst === null || row.lossPct > worst.lossPct) worst = row
    }
    return {
      ok: this.sampledAt > 0,
      sampledAt: this.sampledAt || null,
      intervalMs: this.config.intervalMs,
      windowSize: this.config.windowSize,
      timeoutMs: this.config.timeoutMs,
      targets: rows,
      // 主指标：丢包率最高的那条链路（"现在到底丢不丢包"以它为准）
      lossPct: worst ? worst.lossPct : null,
      avgRtt: worst ? worst.avg : null,
      totalSamples: this.totalSamples,
      /** 本机默认网关：只测「到路由器」这一跳时用它，探不到就是 null。 */
      gateway: defaultGateway(),
      configFile: configPath(),
      error: this.lastError,
    }
  }
}

/** 写一个 JSON 响应。 */
function sendJson(res, status, body, headOnly = false) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(payload),
  })
  if (headOnly) {
    res.end()
    return
  }
  res.end(payload)
}

/** 读请求体（带上限）。 */
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/** `/plugins/dsh-netloss/api` 前缀下的路由分发。 */
function route(req, res, sampler) {
  const method = (req.method ?? 'GET').toUpperCase()
  let sub = ''
  try {
    const pathname = new URL(req.url ?? '/', 'http://local').pathname
    sub = pathname.startsWith(ROUTE) ? pathname.slice(ROUTE.length) : pathname
  } catch {
    sub = ''
  }

  try {
    if (method === 'GET' || method === 'HEAD') {
      if (sub === '' || sub === '/' || sub === '/status') {
        sendJson(res, 200, sampler.snapshot(), method === 'HEAD')
        return
      }
      sendJson(res, 404, { error: 'not found' }, method === 'HEAD')
      return
    }

    if (method === 'POST' && sub === '/config') {
      if (req.headers[CSRF_HEADER] === undefined) {
        sendJson(res, 403, { error: `missing required custom header ${CSRF_HEADER}` })
        return
      }
      readBody(req, 8192)
        .then((raw) => {
          let patch = {}
          try {
            patch = raw.trim() === '' ? {} : JSON.parse(raw)
          } catch {
            sendJson(res, 400, { error: 'invalid JSON body' })
            return
          }
          if (patch?.reset === true) patch = { ...DEFAULTS }
          const applied = sampler.configure(patch)
          const persistError = savePersistedConfig(applied)
          sendJson(res, 200, { applied, persisted: persistError === null, persistError, ...sampler.snapshot() })
        })
        .catch((error) => sendJson(res, 400, { error: describe(error) }))
      return
    }

    sendJson(res, 405, { error: 'method not allowed' })
  } catch (error) {
    sendJson(res, 400, { error: describe(error) })
  }
}

/**
 * Cordis 插件入口。
 * @param {import('cordis').Context} ctx 宿主上下文。
 */
export function apply(ctx) {
  const logger = ctx.logger
  const sampler = new Sampler(logger)

  // 先套用上次保存的配置（没有就用默认值），再开始采样
  const persisted = loadPersistedConfig()
  if (persisted) {
    try {
      sampler.configure(persisted)
    } catch (error) {
      logger?.warn?.(`dsh-netloss: persisted config ignored: ${describe(error)}`)
    }
  }

  // 采样随插件生命周期启停
  ctx.effect(() => {
    try {
      sampler.start()
      logger?.info?.(`dsh-netloss: sampling ${sampler.config.targets.join(', ')} every ${sampler.config.intervalMs}ms`)
    } catch (error) {
      logger?.warn?.(`dsh-netloss: sampler failed to start: ${describe(error)}`)
    }
    return () => sampler.stop()
  })

  // webServer 是可选的（headless 组合里没有）：有就挂路由，没有就只保留采样
  ctx.inject(['webServer'], (sctx) => {
    sctx.effect(() =>
      sctx.webServer.register({
        kind: 'prefix',
        path: ROUTE,
        handler: (req, res) => route(req, res, sampler),
      }),
    )
  })
}
