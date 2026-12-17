/**
 * dsh-netloss — 浏览器半（Client half）。
 *
 * 注册到 conversation.composer.dock：在输入框上方常驻一枚小胶囊，
 * 实时显示当前丢包率与平均延迟；点一下展开每条链路的明细。
 * 数据来自宿主路由 /plugins/dsh-netloss/api/status（同源 fetch）。
 */

window.__ModuleLoader__.load({
  id: 'dsh-netloss',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** 与宿主 index.js 的 ROUTE 必须一致。 */
    const API_STATUS = '/plugins/dsh-netloss/api/status'
    /** 轮询周期：与宿主采样间隔同量级，看起来就是"实时"。 */
    const POLL_MS = 3000

    const TONE = {
      idle: { dot: '#9ca3af', text: 'var(--dsw-text-3, #8b8b8b)' },
      good: { dot: '#22c55e', text: '#16a34a' },
      warn: { dot: '#f59e0b', text: '#d97706' },
      bad: { dot: '#ef4444', text: '#dc2626' },
    }

    /** 丢包率 → 色调。 */
    function toneOf(lossPct) {
      if (lossPct === null || lossPct === undefined) return TONE.idle
      if (lossPct >= 5) return TONE.bad
      if (lossPct > 0) return TONE.warn
      return TONE.good
    }

    /** 丢包率的展示文本（整数不带小数点）。 */
    function formatPercent(value) {
      if (value === null || value === undefined) return '—'
      return Number.isInteger(value) ? String(value) : value.toFixed(1)
    }

    /** 延迟的展示文本。 */
    function formatMs(value) {
      if (value === null || value === undefined) return '—'
      if (value >= 1000) return `${(value / 1000).toFixed(1)}s`
      return `${Math.round(value)}ms`
    }

    /** 一条链路一行明细。 */
    function detailRow(row, index) {
      const tone = toneOf(row.lossPct)
      return h(
        'div',
        {
          key: row.target ?? index,
          style: {
            display: 'flex',
            alignItems: 'baseline',
            gap: 8,
            padding: '2px 0',
            fontVariantNumeric: 'tabular-nums',
          },
        },
        h('span', { style: { width: 6, height: 6, borderRadius: 3, background: tone.dot, flex: 'none', alignSelf: 'center' } }),
        h('span', { style: { color: 'var(--dsw-text-1, #333)', minWidth: 96 } }, row.target),
        h('span', { style: { color: tone.text, minWidth: 54 } }, `丢包 ${formatPercent(row.lossPct)}%`),
        h('span', { style: { color: 'var(--dsw-text-2, #666)' } }, `延迟 ${formatMs(row.avg)}`),
        h('span', { style: { color: 'var(--dsw-text-3, #999)' } }, `抖动 ${row.jitter === null ? '—' : `${row.jitter}ms`}`),
        h('span', { style: { color: 'var(--dsw-text-3, #999)' } }, `${row.recv}/${row.sent}`),
      )
    }

    /** 最近若干次采样的条形图：红条 = 丢包，灰条高度 = 延迟。 */
    function sparkline(rows) {
      const series = (rows && rows[0] && rows[0].history) || []
      if (series.length === 0) return null
      const peak = Math.max(30, ...series.map((value) => (value === null ? 0 : value)))
      return h(
        'span',
        {
          'aria-hidden': true,
          style: { display: 'inline-flex', alignItems: 'flex-end', gap: 1, height: 12, marginLeft: 2 },
        },
        series.map((value, index) => {
          const lost = value === null
          const height = lost ? 12 : Math.max(2, Math.round((value / peak) * 12))
          return h('span', {
            key: index,
            style: {
              width: 2,
              height,
              borderRadius: 1,
              background: lost ? '#ef4444' : 'var(--dsw-border, rgba(127,127,127,0.45))',
            },
          })
        }),
      )
    }

    /** 配置接口（POST，需带自定义头）。 */
    const API_CONFIG = '/plugins/dsh-netloss/api/config'
    const CSRF_HEADER = 'x-dsh-netloss'
    const INTERVALS = [1000, 2000, 3000, 5000, 10000]
    const WINDOWS = [10, 20, 30, 50]

    /** 小按钮样式（选中态高亮）。 */
    function chipStyle(active) {
      return {
        padding: '0 7px',
        height: 20,
        borderRadius: 5,
        border: `1px solid ${
          active ? 'var(--dsw-accent, #3b82f6)' : 'var(--dsw-border, rgba(127,127,127,0.35))'
        }`,
        background: active ? 'rgba(59,130,246,0.12)' : 'transparent',
        color: active ? 'var(--dsw-accent, #3b82f6)' : 'var(--dsw-text-2, #666)',
        fontSize: 11,
        lineHeight: '18px',
        cursor: 'pointer',
      }
    }

    /** 一行标签 + 若干小按钮。 */
    function field(label, children) {
      return h(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 } },
        h('span', { style: { color: 'var(--dsw-text-3, #999)', fontSize: 10, width: 52, flex: 'none' } }, label),
        h('div', { style: { display: 'flex', gap: 4, flexWrap: 'wrap' } }, children),
      )
    }

    /** 展开后的配置卡片：改目标 / 采样间隔 / 统计窗口，保存即生效并落盘。 */
    function ConfigCard({ snap, onSaved }) {
      const startTargets = ((snap && snap.targets) || []).map((row) => row.target)
      const [targets, setTargets] = React.useState(startTargets.join('\n'))
      const [intervalMs, setIntervalMs] = React.useState((snap && snap.intervalMs) || 3000)
      const [windowSize, setWindowSize] = React.useState((snap && snap.windowSize) || 20)
      const [busy, setBusy] = React.useState(false)
      const [notice, setNotice] = React.useState(null)

      const submit = async (body, okText) => {
        setBusy(true)
        setNotice(null)
        try {
          const response = await fetch(API_CONFIG, {
            method: 'POST',
            headers: { 'content-type': 'application/json', [CSRF_HEADER]: '1' },
            cache: 'no-store',
            credentials: 'same-origin',
            body: JSON.stringify(body),
          })
          const data = await response.json()
          if (!response.ok || (data && data.error)) throw new Error((data && data.error) || `HTTP ${response.status}`)
          onSaved(data)
          setNotice(data.persisted === false ? `${okText}（写盘失败：${data.persistError}）` : okText)
        } catch (error) {
          setNotice(`失败：${error && error.message ? error.message : String(error)}`)
        } finally {
          setBusy(false)
        }
      }

      const save = () => {
        const list = targets
          .split(/[\s,，]+/)
          .map((item) => item.trim())
          .filter(Boolean)
        if (list.length === 0) {
          setNotice('至少填一个探测地址')
          return
        }
        void submit({ targets: list, intervalMs, windowSize }, `已生效：${list.length} 个目标 / ${intervalMs / 1000}s`)
      }

      const gateway = snap && snap.gateway

      return h(
        'div',
        {
          style: {
            position: 'absolute',
            bottom: '100%',
            left: '50%',
            transform: 'translateX(-50%)',
            marginBottom: 6,
            width: 292,
            padding: '8px 10px 9px',
            borderRadius: 10,
            border: '1px solid var(--dsw-border, rgba(127,127,127,0.25))',
            background: 'var(--dsw-surface-1, #fff)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.16)',
            fontSize: 11,
            zIndex: 30,
            cursor: 'default',
          },
          onClick: (event) => event.stopPropagation(),
        },
        h('div', { style: { color: 'var(--dsw-text-2, #666)', fontSize: 11, fontWeight: 600 } }, '丢包探测设置'),
        h('textarea', {
          value: targets,
          onChange: (event) => setTargets(event.target.value),
          rows: Math.min(4, Math.max(1, targets.split(/\n/).length)),
          spellCheck: false,
          placeholder: '每行一个地址，如 223.5.5.5',
          style: {
            marginTop: 6,
            width: '100%',
            boxSizing: 'border-box',
            resize: 'vertical',
            padding: '4px 6px',
            borderRadius: 6,
            border: '1px solid var(--dsw-border, rgba(127,127,127,0.35))',
            background: 'transparent',
            color: 'var(--dsw-text-1, #333)',
            font: '11px/16px ui-monospace, SFMono-Regular, Consolas, monospace',
          },
        }),
        h(
          'div',
          { style: { display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' } },
          h('button', { type: 'button', style: chipStyle(false), onClick: () => setTargets('223.5.5.5') }, '阿里 DNS'),
          h('button', { type: 'button', style: chipStyle(false), onClick: () => setTargets('223.5.5.5\n1.1.1.1') }, '国内+国际'),
          gateway
            ? h('button', { type: 'button', style: chipStyle(false), onClick: () => setTargets(gateway) }, `网关 ${gateway}`)
            : null,
        ),
        field(
          '采样',
          INTERVALS.map((ms) =>
            h(
              'button',
              { key: ms, type: 'button', style: chipStyle(ms === intervalMs), onClick: () => setIntervalMs(ms) },
              `${ms / 1000}s`,
            ),
          ),
        ),
        field(
          '窗口',
          WINDOWS.map((size) =>
            h(
              'button',
              { key: size, type: 'button', style: chipStyle(size === windowSize), onClick: () => setWindowSize(size) },
              String(size),
            ),
          ),
        ),
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 6, marginTop: 8 } },
          h(
            'button',
            {
              type: 'button',
              disabled: busy,
              onClick: save,
              style: {
                padding: '2px 10px',
                borderRadius: 6,
                border: '1px solid var(--dsw-accent, #3b82f6)',
                background: busy ? 'rgba(59,130,246,0.2)' : 'var(--dsw-accent, #3b82f6)',
                color: '#fff',
                fontSize: 11,
                cursor: busy ? 'default' : 'pointer',
              },
            },
            busy ? '保存中…' : '保存并生效',
          ),
          h(
            'button',
            {
              type: 'button',
              disabled: busy,
              onClick: () => void submit({ reset: true }, '已恢复默认'),
              style: chipStyle(false),
            },
            '恢复默认',
          ),
        ),
        notice
          ? h('div', { style: { marginTop: 5, color: 'var(--dsw-text-3, #999)', fontSize: 10, lineHeight: '14px' } }, notice)
          : null,
      )
    }

    /** 输入框上方的常驻胶囊。 */
    function NetLossPill() {
      const [snap, setSnap] = React.useState(null)
      const [failure, setFailure] = React.useState(null)
      const [open, setOpen] = React.useState(false)
      const [hover, setHover] = React.useState(false)

      React.useEffect(() => {
        let alive = true
        let timer = null

        const pull = async () => {
          try {
            const response = await fetch(API_STATUS, {
              headers: { accept: 'application/json' },
              cache: 'no-store',
              credentials: 'same-origin',
            })
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            const data = await response.json()
            if (!alive) return
            setSnap(data)
            setFailure(null)
          } catch (error) {
            if (alive) setFailure(error && error.message ? error.message : String(error))
          } finally {
            if (alive) timer = setTimeout(pull, POLL_MS)
          }
        }

        void pull()
        return () => {
          alive = false
          if (timer !== null) clearTimeout(timer)
        }
      }, [])

      const lossPct = snap && snap.ok ? snap.lossPct : null
      const tone = toneOf(failure ? null : lossPct)
      const expanded = !open && hover

      const label = failure
        ? '丢包 —'
        : snap && snap.ok
          ? `丢包 ${formatPercent(lossPct)}%`
          : '丢包 …'

      const latency = snap && snap.ok && snap.avgRtt !== null ? ` · ${formatMs(snap.avgRtt)}` : ''

      const rows = (snap && snap.targets) || []
      const tooltip = failure
        ? `采样接口不可用：${failure}`
        : rows
            .map((row) => `${row.target} 丢包 ${formatPercent(row.lossPct)}% 延迟 ${formatMs(row.avg)} (${row.recv}/${row.sent})`)
            .join('\n')

      return h(
        'div',
        {
          style: { display: 'flex', justifyContent: 'center', padding: '2px 0 4px', position: 'relative' },
        },
        expanded && rows.length > 0
          ? h(
              'div',
              {
                style: {
                  position: 'absolute',
                  bottom: '100%',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  marginBottom: 6,
                  padding: '6px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--dsw-border, rgba(127,127,127,0.25))',
                  background: 'var(--dsw-surface-1, #fff)',
                  boxShadow: '0 6px 18px rgba(0,0,0,0.12)',
                  fontSize: 11,
                  lineHeight: '16px',
                  whiteSpace: 'nowrap',
                  zIndex: 20,
                  pointerEvents: 'none',
                },
              },
              rows.map(detailRow),
              h(
                'div',
                { style: { color: 'var(--dsw-text-3, #999)', fontSize: 10, paddingTop: 2 } },
                `窗口 ${snap.windowSize} 次 · 每 ${Math.round(snap.intervalMs / 1000)}s 采样`,
              ),
            )
          : null,
        open
          ? h(ConfigCard, {
              snap,
              onSaved: (data) => {
                setSnap(data)
                setFailure(null)
              },
            })
          : null,
        h(
          'button',
          {
            type: 'button',
            'aria-expanded': open,
            onClick: () => setOpen((value) => !value),
            onMouseEnter: () => setHover(true),
            onMouseLeave: () => setHover(false),
            title: tooltip,
            'aria-label': tooltip || '丢包率',
            style: {
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '1px 8px',
              borderRadius: 999,
              border: '1px solid var(--dsw-border, rgba(127,127,127,0.25))',
              background: 'transparent',
              fontSize: 11,
              lineHeight: '16px',
              color: tone.text,
              cursor: 'pointer',
              fontVariantNumeric: 'tabular-nums',
              userSelect: 'none',
            },
          },
          h('span', { style: { width: 6, height: 6, borderRadius: 3, background: tone.dot, flex: 'none' } }),
          h('span', null, label),
          latency ? h('span', { style: { color: 'var(--dsw-text-3, #999)' } }, latency) : null,
          sparkline(rows),
        ),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('conversation.composer.dock', () =>
          ctx.slots.register(
            {
              name: 'conversation.composer.dock',
              id: 'dsh-netloss',
              order: 5,
            },
            NetLossPill,
          ),
        )
      },
    }
  },
})