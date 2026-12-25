'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');

const { buildGreetingPayload, listLocales } = require('./lib/greeting-engine');
const { TelemetryCollector } = require('./lib/telemetry');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function sendJson(res, statusCode, body, extraHeaders = {}) {
  const payload = JSON.stringify(body, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept-Language',
    ...extraHeaders
  });
  res.end(payload);
}

function readJsonBody(req, maxBytes = 16384) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (Buffer.byteLength(raw) > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function createAppServer() {
  const telemetry = new TelemetryCollector();
  const publicDir = path.join(__dirname, 'public');

  const heartbeatTimer = setInterval(() => {
    telemetry.broadcast('heartbeat', telemetry.getSnapshot(false));
  }, 1000);
  heartbeatTimer.unref();

  const server = http.createServer(async (req, res) => {
    const startHr = process.hrtime.bigint();
    const requestId = `hw_${crypto.randomBytes(6).toString('hex')}`;
    const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Accept-Language'
      });
      return res.end();
    }

    // Real-time Server-Sent Events stream for dashboard live updates
    if (req.method === 'GET' && pathname === '/api/v1/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*'
      });
      res.write(`event: snapshot\ndata: ${JSON.stringify(telemetry.getSnapshot(true))}\n\n`);
      telemetry.addSseClient(res);
      return;
    }

    const elapsedMs = () => Number(process.hrtime.bigint() - startHr) / 1e6;

    // Health check endpoint
    if (req.method === 'GET' && pathname === '/api/v1/health') {
      const latency = elapsedMs();
      sendJson(res, 200, {
        ok: true,
        service: 'hello-world-gateway',
        version: '1.0.0',
        status: 'healthy',
        timestamp: new Date().toISOString()
      }, { 'X-Request-Id': requestId });
      telemetry.record({
        requestId,
        method: 'GET',
        path: parsedUrl.pathname,
        routePattern: 'GET /api/v1/health',
        status: 200,
        latencyMs: latency,
        preview: 'healthy'
      });
      return;
    }

    // Telemetry snapshot endpoint
    if (req.method === 'GET' && pathname === '/api/v1/metrics') {
      sendJson(res, 200, { ok: true, telemetry: telemetry.getSnapshot(true) }, { 'X-Request-Id': requestId });
      return;
    }

    // Supported locales registry endpoint
    if (req.method === 'GET' && pathname === '/api/v1/locales') {
      const locales = listLocales();
      const latency = elapsedMs();
      sendJson(res, 200, { ok: true, count: locales.length, locales }, { 'X-Request-Id': requestId });
      telemetry.record({
        requestId,
        method: 'GET',
        path: parsedUrl.pathname,
        routePattern: 'GET /api/v1/locales',
        status: 200,
        latencyMs: latency,
        preview: `${locales.length} locales`
      });
      return;
    }

    // Multi-locale batch dispatch endpoint
    if (req.method === 'POST' && pathname === '/api/v1/hello/batch') {
      try {
        const body = await readJsonBody(req);
        const requested = Array.isArray(body.locales) && body.locales.length > 0
          ? body.locales.slice(0, 12)
          : ['zh-CN', 'en-US', 'ja-JP', 'fr-FR', 'ar-SA'];
        const results = requested.map((loc) =>
          buildGreetingPayload({
            rawLocale: loc,
            name: body.name,
            tone: body.tone || 'standard'
          })
        );
        const latency = elapsedMs();
        sendJson(res, 200, {
          ok: true,
          requestId,
          dispatchedCount: results.length,
          latencyMs: Number(latency.toFixed(3)),
          results: results.map((r) => (r.ok ? r.data : r.error))
        }, { 'X-Request-Id': requestId });
        telemetry.record({
          requestId,
          method: 'POST',
          path: pathname,
          routePattern: 'POST /api/v1/hello/batch',
          status: 200,
          latencyMs: latency,
          locale: 'multi',
          edgeNode: 'fanout-mesh',
          preview: `Fan-out (${results.length} locales)`
        });
      } catch (err) {
        const latency = elapsedMs();
        sendJson(res, 400, { ok: false, error: { code: 'BAD_REQUEST', message: err.message } });
        telemetry.record({
          requestId,
          method: 'POST',
          path: pathname,
          routePattern: 'POST /api/v1/hello/batch',
          status: 400,
          latencyMs: latency,
          preview: err.message
        });
      }
      return;
    }

    // Dynamic greeting routes: GET /api/v1/hello and GET /api/v1/hello/:locale
    const helloMatch = pathname.match(/^\/api\/v1\/hello(?:\/([^/]+))?\/?$/);
    if (req.method === 'GET' && helloMatch) {
      const rawLocale = helloMatch[1]
        ? decodeURIComponent(helloMatch[1])
        : parsedUrl.searchParams.get('locale') || 'auto';
      const name = parsedUrl.searchParams.get('name') || '';
      const tone = parsedUrl.searchParams.get('tone') || 'standard';

      const result = buildGreetingPayload({
        rawLocale,
        acceptLanguage: req.headers['accept-language'] || '',
        name,
        tone,
        requestId
      });

      const latency = elapsedMs();
      const routePattern = helloMatch[1] ? 'GET /api/v1/hello/:locale' : 'GET /api/v1/hello';

      if (!result.ok) {
        sendJson(res, result.status, result, {
          'X-Request-Id': requestId,
          'X-Response-Time': `${latency.toFixed(3)}ms`
        });
        telemetry.record({
          requestId,
          method: 'GET',
          path: parsedUrl.pathname + parsedUrl.search,
          routePattern,
          status: result.status,
          latencyMs: latency,
          preview: result.error.code
        });
        return;
      }

      result.data.routing.latencyMs = Number(latency.toFixed(3));
      sendJson(res, 200, result, {
        'X-Request-Id': requestId,
        'X-Edge-Node': result.data.routing.edgeNode,
        'X-Response-Time': `${latency.toFixed(3)}ms`
      });

      telemetry.record({
        requestId,
        method: 'GET',
        path: parsedUrl.pathname + parsedUrl.search,
        routePattern,
        status: 200,
        latencyMs: latency,
        locale: result.data.locale.code,
        edgeNode: result.data.routing.edgeNode,
        preview: result.data.greeting.message
      });
      return;
    }

    // Unknown API route handler
    if (pathname.startsWith('/api/')) {
      const latency = elapsedMs();
      sendJson(res, 404, {
        ok: false,
        error: {
          code: 'ROUTE_NOT_FOUND',
          message: `No API handler registered for ${req.method} ${pathname}`
        }
      });
      telemetry.record({
        requestId,
        method: req.method,
        path: pathname,
        routePattern: 'UNMATCHED /api/*',
        status: 404,
        latencyMs: latency,
        preview: 'ROUTE_NOT_FOUND'
      });
      return;
    }

    // Static frontend assets from ./public
    const cleanRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const resolvedFile = path.resolve(publicDir, cleanRel);
    if (!resolvedFile.startsWith(publicDir)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }

    fs.readFile(resolvedFile, (err, content) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Not Found');
      }
      const ext = path.extname(resolvedFile).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      res.end(content);
    });
  });

  return { server, telemetry };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';
  const { server } = createAppServer();
  server.listen(port, host, () => {
    console.log(`[hello-world-gateway] Listening on http://localhost:${port}`);
  });
}

module.exports = { createAppServer };
