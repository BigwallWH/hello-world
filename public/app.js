(function () {
  'use strict';

  const state = {
    selectedLocale: 'zh-CN',
    locales: [],
    rpsSeries: new Array(30).fill(0),
    traces: [],
    byLocale: {},
    isBursting: false
  };

  const els = {
    chipContainer: document.getElementById('locale-chip-container'),
    form: document.getElementById('greeting-request-form'),
    inputName: document.getElementById('input-target-name'),
    selectTone: document.getElementById('select-greeting-tone'),
    previewMethod: document.getElementById('preview-http-method'),
    previewUrl: document.getElementById('preview-route-url'),
    stageEdge: document.getElementById('stage-edge-node'),
    stageClock: document.getElementById('stage-local-clock'),
    stageLatency: document.getElementById('stage-latency'),
    stageText: document.getElementById('stage-greeting-text'),
    stagePhonetic: document.getElementById('stage-greeting-phonetic'),
    stageNote: document.getElementById('stage-greeting-note'),
    jsonViewer: document.getElementById('json-response-viewer'),
    fanoutContainer: document.getElementById('batch-fanout-container'),
    fanoutGrid: document.getElementById('batch-fanout-grid'),
    kpiTotal: document.getElementById('kpi-total-requests'),
    kpiSuccess: document.getElementById('kpi-success-rate'),
    kpiRps: document.getElementById('kpi-current-rps'),
    kpiP95: document.getElementById('kpi-p95-latency'),
    kpiP50P99: document.getElementById('kpi-p50-p99'),
    kpiMemory: document.getElementById('kpi-memory'),
    kpiLocalesCount: document.getElementById('kpi-locales-count'),
    runtimeMeta: document.getElementById('runtime-meta-badge'),
    streamBadgeText: document.getElementById('stream-status-text'),
    canvas: document.getElementById('rps-sparkline-canvas'),
    peakLabel: document.getElementById('chart-peak-label'),
    distList: document.getElementById('locale-distribution-list'),
    traceBody: document.getElementById('trace-table-body'),
    btnCopyCurl: document.getElementById('btn-copy-curl'),
    btnFanout: document.getElementById('btn-fanout-batch'),
    btnBurst: document.getElementById('btn-simulate-burst'),
    btnTest404: document.getElementById('btn-test-404')
  };

  function buildCurrentApiPath() {
    const params = new URLSearchParams();
    const nameVal = els.inputName.value.trim();
    const toneVal = els.selectTone.value;
    if (nameVal) params.set('name', nameVal);
    if (toneVal) params.set('tone', toneVal);
    const qs = params.toString();
    const base = state.selectedLocale === 'auto'
      ? '/api/v1/hello'
      : `/api/v1/hello/${encodeURIComponent(state.selectedLocale)}`;
    return qs ? `${base}?${qs}` : base;
  }

  function refreshUrlPreview(method = 'GET', overridePath = null) {
    els.previewMethod.textContent = method;
    els.previewUrl.textContent = overridePath || buildCurrentApiPath();
  }

  function renderLocaleChips() {
    const items = [
      { code: 'auto', language: 'Auto 协商' },
      ...state.locales
    ];
    els.chipContainer.innerHTML = '';
    for (const loc of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `locale-chip-${loc.code}`;
      btn.className = `locale-chip${state.selectedLocale === loc.code ? ' active' : ''}`;
      btn.innerHTML = `<span>${loc.language}</span><code>${loc.code}</code>`;
      btn.addEventListener('click', () => {
        state.selectedLocale = loc.code;
        renderLocaleChips();
        refreshUrlPreview('GET');
        dispatchGreetingRequest();
      });
      els.chipContainer.appendChild(btn);
    }
  }

  async function dispatchGreetingRequest(overridePath = null) {
    const apiPath = overridePath || buildCurrentApiPath();
    refreshUrlPreview('GET', apiPath);
    els.fanoutContainer.hidden = true;

    try {
      const res = await fetch(apiPath);
      const body = await res.json();
      els.jsonViewer.textContent = JSON.stringify(body, null, 2);

      if (body.ok && body.data) {
        const { greeting, locale, routing } = body.data;
        els.stageText.textContent = greeting.message;
        els.stageText.dir = greeting.direction || 'ltr';
        els.stagePhonetic.textContent = greeting.phonetic;
        els.stageNote.textContent = `${locale.englishName} (${locale.code}) · 匹配策略: ${locale.resolution} · ${locale.note}`;
        els.stageEdge.textContent = `EDGE: ${routing.edgeNode}`;
        els.stageClock.textContent = `LOCAL (${routing.timeZone}): ${routing.localTime}`;
        els.stageLatency.textContent = `LATENCY: ${routing.latencyMs} ms`;
      } else if (body.error) {
        els.stageText.textContent = `404 · ${body.error.code}`;
        els.stageText.dir = 'ltr';
        els.stagePhonetic.textContent = body.error.message;
        els.stageNote.textContent = '动态路由网关拦截了未注册的语言标识符。';
      }
    } catch (err) {
      els.jsonViewer.textContent = JSON.stringify({ ok: false, error: err.message }, null, 2);
    }
  }

  async function dispatchBatchFanout() {
    refreshUrlPreview('POST', '/api/v1/hello/batch');
    const payload = {
      name: els.inputName.value.trim() || undefined,
      tone: els.selectTone.value,
      locales: state.locales.map((l) => l.code)
    };

    const res = await fetch('/api/v1/hello/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const body = await res.json();
    els.jsonViewer.textContent = JSON.stringify(body, null, 2);

    if (body.ok && Array.isArray(body.results)) {
      els.fanoutGrid.innerHTML = '';
      for (const item of body.results) {
        if (!item.greeting) continue;
        const card = document.createElement('div');
        card.className = 'fanout-item';
        card.innerHTML = `
          <div class="fanout-item-head">
            <span>${item.locale.code}</span>
            <span>${item.routing.edgeNode}</span>
          </div>
          <div class="fanout-item-msg" dir="${item.greeting.direction}">${escapeHtml(item.greeting.message)}</div>
        `;
        els.fanoutGrid.appendChild(card);
      }
      els.fanoutContainer.hidden = false;
    }
  }

  async function simulateTrafficBurst() {
    if (state.isBursting || state.locales.length === 0) return;
    state.isBursting = true;
    els.btnBurst.disabled = true;
    els.btnBurst.textContent = '脉冲发送中...';

    const tones = ['standard', 'formal', 'poetic', 'geek'];
    for (let i = 0; i < 15; i += 1) {
      const randomLoc = state.locales[i % state.locales.length].code;
      const randomTone = tones[i % tones.length];
      const name = els.inputName.value.trim() || '';
      const q = new URLSearchParams({ tone: randomTone });
      if (name) q.set('name', name);
      await fetch(`/api/v1/hello/${randomLoc}?${q.toString()}`);
      await new Promise((r) => setTimeout(r, 55));
    }

    state.isBursting = false;
    els.btnBurst.disabled = false;
    els.btnBurst.textContent = '压测脉冲 (15 req)';
  }

  function applyTelemetrySnapshot(snap) {
    if (!snap) return;
    els.kpiTotal.textContent = snap.traffic.totalRequests.toLocaleString();
    els.kpiSuccess.textContent = `成功率 ${snap.traffic.successRate.toFixed(2)}%`;
    els.kpiRps.textContent = snap.traffic.currentRps.toFixed(2);
    els.kpiP95.textContent = `${snap.latencyMs.p95.toFixed(2)} ms`;
    els.kpiP50P99.textContent = `P50 ${snap.latencyMs.p50.toFixed(2)}ms · P99 ${snap.latencyMs.p99.toFixed(2)}ms`;
    els.kpiMemory.textContent = `${snap.runtime.rssMb} MB`;
    els.runtimeMeta.textContent = `Node ${snap.runtime.nodeVersion} · Uptime ${snap.uptimeSeconds}s`;

    if (Array.isArray(snap.traffic.rpsSeries)) {
      state.rpsSeries = snap.traffic.rpsSeries;
      drawSparkline();
    }

    if (snap.distribution && snap.distribution.byLocale) {
      state.byLocale = snap.distribution.byLocale;
      renderLocaleDistribution();
    }

    if (Array.isArray(snap.recentTraces)) {
      state.traces = snap.recentTraces;
      renderTraceTable();
    }
  }

  function renderLocaleDistribution() {
    const entries = Object.entries(state.byLocale).sort((a, b) => b[1] - a[1]);
    const maxCount = entries.length > 0 ? Math.max(...entries.map((e) => e[1]), 1) : 1;

    if (entries.length === 0) {
      els.distList.innerHTML = '<div style="font-size:12px;color:var(--text-muted);">暂无区域命中统计</div>';
      return;
    }

    els.distList.innerHTML = entries
      .slice(0, 7)
      .map(([code, count]) => {
        const pct = Math.round((count / maxCount) * 100);
        return `
          <div class="dist-row">
            <span>${escapeHtml(code)}</span>
            <div class="dist-track"><div class="dist-fill" style="width:${pct}%"></div></div>
            <span class="dist-count">${count}</span>
          </div>
        `;
      })
      .join('');
  }

  function renderTraceTable() {
    if (state.traces.length === 0) return;
    els.traceBody.innerHTML = state.traces
      .slice(0, 14)
      .map((t) => {
        const timeStr = t.timestamp.slice(11, 23);
        const statusClass = t.status >= 400 ? 'badge-err' : 'badge-ok';
        return `
          <tr>
            <td>${escapeHtml(t.requestId)}</td>
            <td>${escapeHtml(timeStr)}</td>
            <td>${escapeHtml(t.method)} ${escapeHtml(t.path)}</td>
            <td>${escapeHtml(t.edgeNode)}</td>
            <td class="${statusClass}">${t.status}</td>
            <td>${t.latencyMs.toFixed(2)} ms</td>
            <td class="preview-cell">${escapeHtml(t.preview)}</td>
          </tr>
        `;
      })
      .join('');
  }

  function drawSparkline() {
    const canvas = els.canvas;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = rect.width || 460;
    const height = rect.height || 140;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const style = getComputedStyle(document.documentElement);
    const accent = style.getPropertyValue('--accent-primary').trim() || '#197f73';
    const border = style.getPropertyValue('--border-subtle').trim() || '#dde3ea';
    const muted = style.getPropertyValue('--text-muted').trim() || '#768394';

    ctx.clearRect(0, 0, width, height);

    const series = state.rpsSeries;
    const peak = Math.max(...series, 0);
    const maxY = Math.max(peak, 4);
    els.peakLabel.textContent = `峰值: ${peak} req/s`;

    const padLeft = 26;
    const padRight = 8;
    const padTop = 10;
    const padBottom = 18;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    // Horizontal reference lines
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.font = '11px monospace';
    ctx.fillStyle = muted;
    [0, 0.5, 1].forEach((ratio) => {
      const y = padTop + plotH * (1 - ratio);
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.stroke();
      const val = Math.round(maxY * ratio);
      ctx.fillText(String(val), 2, y + 3);
    });

    if (series.length < 2) return;

    const stepX = plotW / (series.length - 1);
    const points = series.map((val, idx) => ({
      x: padLeft + idx * stepX,
      y: padTop + plotH - (val / maxY) * plotH
    }));

    // Soft area fill
    ctx.beginPath();
    ctx.moveTo(points[0].x, padTop + plotH);
    points.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(points[points.length - 1].x, padTop + plotH);
    ctx.closePath();
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.restore();

    // Main line
    ctx.beginPath();
    points.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Latest point marker
    const last = points[points.length - 1];
    ctx.beginPath();
    ctx.arc(last.x, last.y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
  }

  function connectEventStream() {
    const es = new EventSource('/api/v1/events');
    es.addEventListener('snapshot', (e) => {
      els.streamBadgeText.textContent = 'SSE 实时流已连接';
      applyTelemetrySnapshot(JSON.parse(e.data));
    });
    es.addEventListener('trace', (e) => {
      const payload = JSON.parse(e.data);
      if (payload.trace) {
        state.traces.unshift(payload.trace);
        state.traces = state.traces.slice(0, 40);
        renderTraceTable();
      }
      if (payload.summary) {
        applyTelemetrySnapshot(payload.summary);
      }
    });
    es.addEventListener('heartbeat', (e) => {
      applyTelemetrySnapshot(JSON.parse(e.data));
    });
    es.onerror = () => {
      els.streamBadgeText.textContent = 'SSE 重连中...';
    };
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function init() {
    const locRes = await fetch('/api/v1/locales');
    const locData = await locRes.json();
    state.locales = locData.locales || [];
    els.kpiLocalesCount.textContent = `${state.locales.length} 个活跃区域节点`;

    renderLocaleChips();
    refreshUrlPreview('GET');
    connectEventStream();

    els.form.addEventListener('submit', (e) => {
      e.preventDefault();
      dispatchGreetingRequest();
    });
    els.inputName.addEventListener('input', () => refreshUrlPreview('GET'));
    els.selectTone.addEventListener('change', () => {
      refreshUrlPreview('GET');
      dispatchGreetingRequest();
    });
    els.btnFanout.addEventListener('click', dispatchBatchFanout);
    els.btnBurst.addEventListener('click', simulateTrafficBurst);
    els.btnTest404.addEventListener('click', () => dispatchGreetingRequest('/api/v1/hello/klingon-TLH'));
    els.btnCopyCurl.addEventListener('click', async () => {
      const cmd = `curl -s "${window.location.origin}${buildCurrentApiPath()}" | jq .`;
      try {
        await navigator.clipboard.writeText(cmd);
        els.btnCopyCurl.textContent = '已复制 cURL';
        setTimeout(() => {
          els.btnCopyCurl.textContent = '复制 cURL';
        }, 1400);
      } catch {
        els.jsonViewer.textContent = `# Copy command:\n${cmd}`;
      }
    });

    window.addEventListener('resize', drawSparkline);
    await dispatchGreetingRequest();
  }

  init();
})();
