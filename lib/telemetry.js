'use strict';

const os = require('node:os');

class TelemetryCollector {
  constructor({ maxTraces = 60, maxLatencySamples = 500, windowSeconds = 30 } = {}) {
    this.startedAt = Date.now();
    this.maxTraces = maxTraces;
    this.maxLatencySamples = maxLatencySamples;
    this.windowSeconds = windowSeconds;

    this.totalRequests = 0;
    this.errorRequests = 0;
    this.routeCounts = Object.create(null);
    this.localeCounts = Object.create(null);
    this.statusCounts = Object.create(null);
    this.latencySamplesMs = [];
    this.traces = [];
    this.secondBuckets = new Map();
    this.sseClients = new Set();
  }

  record({ requestId, method, path, routePattern, status, latencyMs, locale, edgeNode, preview }) {
    const now = Date.now();
    const sec = Math.floor(now / 1000);

    this.totalRequests += 1;
    if (status >= 400) {
      this.errorRequests += 1;
    }

    this.routeCounts[routePattern] = (this.routeCounts[routePattern] || 0) + 1;
    this.statusCounts[status] = (this.statusCounts[status] || 0) + 1;
    if (locale) {
      this.localeCounts[locale] = (this.localeCounts[locale] || 0) + 1;
    }

    this.latencySamplesMs.push(latencyMs);
    if (this.latencySamplesMs.length > this.maxLatencySamples) {
      this.latencySamplesMs.shift();
    }

    this.secondBuckets.set(sec, (this.secondBuckets.get(sec) || 0) + 1);
    this._pruneBuckets(sec);

    const trace = {
      requestId,
      timestamp: new Date(now).toISOString(),
      method,
      path,
      route: routePattern,
      status,
      latencyMs: Number(latencyMs.toFixed(3)),
      locale: locale || '—',
      edgeNode: edgeNode || 'local-gw',
      preview: preview || ''
    };

    this.traces.unshift(trace);
    if (this.traces.length > this.maxTraces) {
      this.traces.pop();
    }

    this.broadcast('trace', { trace, summary: this.getSnapshot(false) });
    return trace;
  }

  _pruneBuckets(currentSec) {
    const cutoff = currentSec - this.windowSeconds - 2;
    for (const key of this.secondBuckets.keys()) {
      if (key < cutoff) {
        this.secondBuckets.delete(key);
      }
    }
  }

  _percentile(sorted, p) {
    if (sorted.length === 0) return 0;
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
    return Number(sorted[idx].toFixed(3));
  }

  getSnapshot(includeTraces = true) {
    const now = Date.now();
    const currentSec = Math.floor(now / 1000);
    this._pruneBuckets(currentSec);

    const series = [];
    let recentCount5s = 0;
    for (let i = this.windowSeconds - 1; i >= 0; i -= 1) {
      const targetSec = currentSec - i;
      const count = this.secondBuckets.get(targetSec) || 0;
      series.push(count);
      if (i < 5) recentCount5s += count;
    }

    const sortedLatencies = [...this.latencySamplesMs].sort((a, b) => a - b);
    const avgLatency =
      sortedLatencies.length > 0
        ? Number((sortedLatencies.reduce((sum, v) => sum + v, 0) / sortedLatencies.length).toFixed(3))
        : 0;

    const mem = process.memoryUsage();

    const snapshot = {
      status: 'operational',
      uptimeSeconds: Math.floor((now - this.startedAt) / 1000),
      activeStreams: this.sseClients.size,
      traffic: {
        totalRequests: this.totalRequests,
        errorRequests: this.errorRequests,
        successRate:
          this.totalRequests === 0
            ? 100
            : Number((((this.totalRequests - this.errorRequests) / this.totalRequests) * 100).toFixed(2)),
        currentRps: Number((recentCount5s / 5).toFixed(2)),
        rpsSeries: series
      },
      latencyMs: {
        avg: avgLatency,
        p50: this._percentile(sortedLatencies, 50),
        p95: this._percentile(sortedLatencies, 95),
        p99: this._percentile(sortedLatencies, 99)
      },
      distribution: {
        byLocale: { ...this.localeCounts },
        byRoute: { ...this.routeCounts },
        byStatus: { ...this.statusCounts }
      },
      runtime: {
        nodeVersion: process.version,
        platform: `${os.platform()}/${os.arch()}`,
        rssMb: Number((mem.rss / 1048576).toFixed(2)),
        heapUsedMb: Number((mem.heapUsed / 1048576).toFixed(2))
      }
    };

    if (includeTraces) {
      snapshot.recentTraces = this.traces;
    }
    return snapshot;
  }

  addSseClient(res) {
    this.sseClients.add(res);
    res.on('close', () => {
      this.sseClients.delete(res);
    });
  }

  broadcast(event, payload) {
    if (this.sseClients.size === 0) return;
    const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of this.sseClients) {
      try {
        client.write(frame);
      } catch {
        this.sseClients.delete(client);
      }
    }
  }
}

module.exports = { TelemetryCollector };
