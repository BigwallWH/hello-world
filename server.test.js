'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAppServer } = require('./server');

async function withServer(fn) {
  const { server } = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('GET /api/v1/health returns healthy operational status', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.status, 'healthy');
  });
});

test('GET /api/v1/hello/:locale resolves dynamic route, custom name, and tone', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/v1/hello/ja-JP?name=Bigwall&tone=formal`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.locale.code, 'ja-JP');
    assert.equal(body.data.greeting.tone, 'formal');
    assert.match(body.data.greeting.message, /Bigwall/);
  });
});

test('GET /api/v1/hello negotiates locale from Accept-Language header and handles RTL', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/v1/hello`, {
      headers: { 'Accept-Language': 'ar-SA,ar;q=0.9,en;q=0.8' }
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.locale.code, 'ar-SA');
    assert.equal(body.data.greeting.direction, 'rtl');
  });
});

test('GET /api/v1/hello/:locale returns structured 404 for unknown locale', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/v1/hello/tlh-KLINGON`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.error.code, 'LOCALE_NOT_SUPPORTED');
  });
});

test('POST /api/v1/hello/batch dispatches multi-region fan-out and updates metrics', async () => {
  await withServer(async (baseUrl) => {
    const batchRes = await fetch(`${baseUrl}/api/v1/hello/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bigwall',
        tone: 'geek',
        locales: ['zh-CN', 'en-US', 'fr-FR']
      })
    });
    assert.equal(batchRes.status, 200);
    const batchBody = await batchRes.json();
    assert.equal(batchBody.dispatchedCount, 3);

    const metricsRes = await fetch(`${baseUrl}/api/v1/metrics`);
    const metricsBody = await metricsRes.json();
    assert.equal(metricsBody.ok, true);
    assert.ok(metricsBody.telemetry.traffic.totalRequests >= 1);
    assert.ok(Array.isArray(metricsBody.telemetry.recentTraces));
  });
});
