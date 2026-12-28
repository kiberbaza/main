/**
 * Automated test suite for KiberBAZA Onboarding State, Privacy Opt-Out,
 * Production Origin/Path Gating, Mocked-Network Fetch Transport,
 * Legacy Migration, Multi-Tab Deduplication, Fallback Storage, and Retry Safety.
 *
 * Strictly uses mocked fetch / local transports — ZERO real network requests.
 * Run via: npm run test:onboarding
 */

import assert from 'node:assert/strict';
import {
  ANALYTICS_STORAGE_KEY,
  FetchAnalyticsTransport,
  LEGACY_ANALYTICS_STORAGE_KEY,
  LocalTestAnalyticsTransport,
  OnboardingAnalytics,
  isProductionAnalyticsRuntime,
  resolveProductionAnalyticsEndpoint
} from '../src/onboarding/analytics.ts';
import {
  ONBOARDING_STORAGE_KEY,
  ONBOARDING_VERSION,
  OnboardingStore,
  SafeStorage,
  type StorageLike
} from '../src/onboarding/storage.ts';
import type { AnalyticsSendPayload, AnalyticsTransport } from '../src/onboarding/types.ts';

class MemoryStorage implements StorageLike {
  private data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.has(k) ? this.data.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, v);
  }
  removeItem(k: string): void {
    this.data.delete(k);
  }
}

class ThrowingStorage implements StorageLike {
  getItem(): string | null {
    throw new Error('SecurityError: storage disabled');
  }
  setItem(): void {
    throw new Error('QuotaExceededError: storage disabled');
  }
  removeItem(): void {
    throw new Error('SecurityError: storage disabled');
  }
}

let passed = 0;
const results: string[] = [];

async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed++;
  results.push(`PASS: ${name}`);
}

const PROD_URL = 'https://functions.yandexcloud.net/d4erl3n4bbidu6q1v89m';

async function run() {
  // 1. Separate production storage keys
  await test('Onboarding, live analytics, and legacy stub use separate storage keys', () => {
    assert.equal(ANALYTICS_STORAGE_KEY, 'kiberbaza-analytics-live-v1');
    assert.notEqual(ONBOARDING_STORAGE_KEY, ANALYTICS_STORAGE_KEY);
    assert.notEqual(LEGACY_ANALYTICS_STORAGE_KEY, ANALYTICS_STORAGE_KEY);
  });

  // 2. Production runtime origin/path gating (zero real requests on dev/localhost/preview)
  await test('Endpoint resolves ONLY in production on https://kiberbaza.github.io/main/', () => {
    assert.equal(
      resolveProductionAnalyticsEndpoint(PROD_URL, { origin: 'https://kiberbaza.github.io', pathname: '/main/' }, true),
      PROD_URL
    );
    assert.equal(
      resolveProductionAnalyticsEndpoint(PROD_URL, { origin: 'https://kiberbaza.github.io', pathname: '/main' }, true),
      PROD_URL
    );
    assert.equal(
      resolveProductionAnalyticsEndpoint(PROD_URL, { origin: 'https://kiberbaza.github.io', pathname: '/main/index.html' }, true),
      PROD_URL
    );

    // Local dev, localhost preview, non-prod build, other origins/paths -> MUST return null
    assert.equal(
      resolveProductionAnalyticsEndpoint(PROD_URL, { origin: 'https://kiberbaza.github.io', pathname: '/main/' }, false),
      null
    );
    assert.equal(
      resolveProductionAnalyticsEndpoint(PROD_URL, { origin: 'http://127.0.0.1:4173', pathname: '/main/' }, true),
      null
    );
    assert.equal(
      resolveProductionAnalyticsEndpoint(PROD_URL, { origin: 'http://localhost:5173', pathname: '/' }, true),
      null
    );
    assert.equal(
      resolveProductionAnalyticsEndpoint(PROD_URL, { origin: 'https://kiberbaza.github.io', pathname: '/other/' }, true),
      null
    );
    assert.equal(
      isProductionAnalyticsRuntime({ origin: 'https://evil.example', pathname: '/main/' }, true),
      false
    );
  });

  // 3. Mocked fetch: verifies exact HTTP options, strict 5-field JSON, HTTP 200 + {ok:true}, and safe `this` binding
  await test('FetchAnalyticsTransport sends exact POST headers/options, avoids Illegal invocation, and validates 200 + {ok:true}', async () => {
    const captured: { url: string; init: RequestInit }[] = [];
    const mockFetch = (async function (this: unknown, input: RequestInfo | URL, init?: RequestInit) {
      // Simulate real browser Window.fetch Illegal invocation check
      if (this !== undefined && this !== globalThis) {
        throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation");
      }
      captured.push({ url: String(input), init: init || {} });
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }) as typeof fetch;

    const transport = new FetchAnalyticsTransport(PROD_URL, { fetchImpl: mockFetch });
    const mem = new MemoryStorage();
    const analytics = new OnboardingAnalytics({
      storage: mem,
      config: { enabled: true, endpoint: PROD_URL, transport }
    });

    const res = await analytics.trackFirstInteraction('onboarding_completed', '1.0');
    assert.equal(res.dispatched, true);
    assert.equal(res.confirmed, true);
    assert.equal(res.reason, 'sent_confirmed');
    assert.equal(captured.length, 1);
    assert.equal(captured[0].url, PROD_URL);
    assert.equal(captured[0].init.method, 'POST');
    assert.equal(captured[0].init.keepalive, true);
    assert.equal(captured[0].init.credentials, 'omit');
    assert.equal(captured[0].init.referrerPolicy, 'no-referrer');
    assert.equal(captured[0].init.redirect, 'error');
    assert.deepEqual(captured[0].init.headers, { 'Content-Type': 'application/json' });

    const body = JSON.parse(String(captured[0].init.body));
    assert.deepEqual(
      Object.keys(body).sort(),
      ['eventId', 'eventName', 'onboardingVersion', 'timestamp', 'visitorId']
    );
    assert.equal(body.eventName, 'onboarding_completed');
    assert.equal(body.onboardingVersion, '1.0');
    assert.ok(!Number.isNaN(Date.parse(body.timestamp)));
  });

  // 4. Mocked fetch rejects HTTP 200 with ok!==true, non-200 statuses, and invalid JSON
  await test('FetchAnalyticsTransport confirms ONLY on HTTP 200 with JSON ok===true', async () => {
    const badResponses = [
      new Response(JSON.stringify({ ok: false }), { status: 200 }),
      new Response('not-json', { status: 200 }),
      new Response(JSON.stringify({ ok: true }), { status: 201 }),
      new Response(JSON.stringify({ ok: true }), { status: 500 })
    ];

    for (const fakeRes of badResponses) {
      const transport = new FetchAnalyticsTransport(PROD_URL, {
        fetchImpl: (async () => fakeRes) as typeof fetch
      });
      const r = await transport.send({
        eventId: 'e1',
        visitorId: 'v1',
        eventName: 'onboarding_skipped',
        onboardingVersion: '1.0',
        timestamp: new Date().toISOString()
      });
      assert.equal(r.confirmed, false);
    }
  });

  // 5. Mocked fetch 400/415 marks event permanentlyFailed and stops auto-retries
  await test('HTTP 400 and 415 mark event permanentlyFailed and stop automatic retries', async () => {
    let calls = 0;
    const mockFetch = (async () => {
      calls++;
      return new Response(JSON.stringify({ ok: false }), { status: 400 });
    }) as typeof fetch;

    const transport = new FetchAnalyticsTransport(PROD_URL, { fetchImpl: mockFetch });
    const mem = new MemoryStorage();
    const analytics = new OnboardingAnalytics({
      storage: mem,
      config: { enabled: true, endpoint: PROD_URL, transport, minRetryIntervalMs: 0 }
    });

    const first = await analytics.trackFirstInteraction('onboarding_completed');
    assert.equal(first.confirmed, false);
    assert.equal(first.reason, 'permanently_failed');
    assert.equal(analytics.loadState().recordedEvent?.permanentlyFailed, true);
    assert.equal(calls, 1);

    const retry = await analytics.retryPendingIfNeeded({ bypassCooldown: true });
    assert.equal(retry.dispatched, false);
    assert.equal(retry.reason, 'permanently_failed');
    assert.equal(calls, 1);
  });

  // 6. Timeout aborts cleanly and allows subsequent retry
  await test('FetchAnalyticsTransport aborts on timeout and preserves pending event for retry', async () => {
    const hangingFetch = ((_url: RequestInfo | URL, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('The operation was aborted');
          err.name = 'AbortError';
          reject(err);
        });
      })) as typeof fetch;

    const transport = new FetchAnalyticsTransport(PROD_URL, {
      timeoutMs: 35,
      fetchImpl: hangingFetch
    });
    const mem = new MemoryStorage();
    const analytics = new OnboardingAnalytics({
      storage: mem,
      config: { enabled: true, endpoint: PROD_URL, transport }
    });

    const res = await analytics.trackFirstInteraction('onboarding_skipped');
    assert.equal(res.confirmed, false);
    assert.equal(res.event?.lastError, 'Request timeout');
    assert.equal(res.event?.permanentlyFailed, false);
  });

  // 7. Both outcomes (completed & skipped / Escape) and reload persistence
  await test('First visit completed & skipped (incl. Escape) persist and do not reopen after reload', async () => {
    const mem1 = new MemoryStorage();
    const store1 = new OnboardingStore({ storage: mem1, totalSlides: 5 });
    for (let i = 0; i < 5; i++) store1.recordSlideProgress(i, false);
    const fin1 = store1.finish('completed', false, '2026-12-28T10:00:00.000Z');
    assert.equal(fin1.wasFirstCompletion, true);
    assert.equal(fin1.state.status, 'completed');
    assert.equal(new OnboardingStore({ storage: mem1, totalSlides: 5 }).shouldAutoOpen(), false);

    // Escape / Skip on intermediate slide -> onboarding_skipped
    const mem2 = new MemoryStorage();
    const store2 = new OnboardingStore({ storage: mem2, totalSlides: 5 });
    store2.recordSlideProgress(2, false);
    const fin2 = store2.finish('skipped', false, '2026-12-28T11:00:00.000Z');
    assert.equal(fin2.wasFirstCompletion, true);
    assert.equal(fin2.state.status, 'skipped');

    const sent: AnalyticsSendPayload[] = [];
    const mockFetch = (async (_u: RequestInfo | URL, init?: RequestInit) => {
      sent.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;
    const analytics2 = new OnboardingAnalytics({
      storage: mem2,
      config: { enabled: true, endpoint: PROD_URL, transport: new FetchAnalyticsTransport(PROD_URL, { fetchImpl: mockFetch }) }
    });
    const r = await analytics2.trackFirstInteraction('onboarding_skipped');
    assert.equal(r.confirmed, true);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].eventName, 'onboarding_skipped');
  });

  // 8. Legacy local-stub migration: NEVER resends old stub events, DOES carry over optOut=true
  await test('Legacy stub events are NOT migrated or resent; legacy optOut=true IS carried over', async () => {
    // Case A: legacy stub recordedEvent must NOT be resent
    const memA = new MemoryStorage();
    memA.setItem(
      LEGACY_ANALYTICS_STORAGE_KEY,
      JSON.stringify({
        optOut: false,
        visitorId: 'legacy-visitor-stub',
        recordedEvent: {
          eventId: 'legacy-event-stub',
          eventName: 'onboarding_completed',
          onboardingVersion: '1.0',
          timestamp: '2026-12-28T09:00:00.000Z',
          confirmedByServer: false,
          attempts: 1,
          lastError: null
        }
      })
    );

    let callsA = 0;
    const analyticsA = new OnboardingAnalytics({
      storage: memA,
      config: {
        enabled: true,
        endpoint: PROD_URL,
        transport: {
          async send() {
            callsA++;
            return { confirmed: true, mode: 'remote' };
          }
        }
      }
    });

    assert.equal(analyticsA.loadState().recordedEvent, null);
    assert.equal(analyticsA.loadState().visitorId, null);
    const retryA = await analyticsA.retryPendingIfNeeded({ bypassCooldown: true });
    assert.equal(retryA.dispatched, false);
    assert.equal(callsA, 0);

    // Case B: legacy optOut=true MUST be carried over into live storage key
    const memB = new MemoryStorage();
    memB.setItem(
      LEGACY_ANALYTICS_STORAGE_KEY,
      JSON.stringify({ optOut: true, visitorId: null, recordedEvent: null })
    );
    let callsB = 0;
    const analyticsB = new OnboardingAnalytics({
      storage: memB,
      config: {
        enabled: true,
        endpoint: PROD_URL,
        transport: {
          async send() {
            callsB++;
            return { confirmed: true, mode: 'remote' };
          }
        }
      }
    });

    assert.equal(analyticsB.isOptedOut(), true);
    const trackB = await analyticsB.trackFirstInteraction('onboarding_completed');
    assert.equal(trackB.dispatched, false);
    assert.equal(trackB.reason, 'opted_out');
    assert.equal(callsB, 0);
  });

  // 9. Opt-out during pending/in-flight request deletes pending record, late response doesn't restore, unchecking doesn't retroactively send
  await test('Opt-out clears pending event, blocks late response resurrection, and unchecking does not send retroactively', async () => {
    const mem = new MemoryStorage();
    let resolvePending!: (v: Response) => void;
    const slowFetch = (() =>
      new Promise<Response>((resolve) => {
        resolvePending = resolve;
      })) as typeof fetch;

    const analytics = new OnboardingAnalytics({
      storage: mem,
      config: {
        enabled: true,
        endpoint: PROD_URL,
        transport: new FetchAnalyticsTransport(PROD_URL, { fetchImpl: slowFetch })
      }
    });

    const pendingPromise = analytics.trackFirstInteraction('onboarding_completed');
    // User opts out while request is still in-flight (before confirmation)
    analytics.setOptOut(true);
    assert.equal(analytics.loadState().recordedEvent, null);
    assert.equal(analytics.loadState().visitorId, null);

    // Late response arrives -> MUST NOT restore recordedEvent
    resolvePending(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const res = await pendingPromise;
    assert.equal(res.reason, 'opted_out');
    assert.equal(analytics.loadState().recordedEvent, null);

    // User later unchecks opt-out -> MUST NOT send retroactively
    analytics.setOptOut(false);
    const retryAfterUncheck = await analytics.retryPendingIfNeeded({ bypassCooldown: true });
    assert.equal(retryAfterUncheck.dispatched, false);
  });

  // 10. Lost response / temporary server outage -> idempotent retry with SAME visitorId & eventId, plus late-error cannot undo confirmation
  await test('Network loss retries with identical visitorId/eventId; late failure cannot overwrite confirmation', async () => {
    const mem = new MemoryStorage();
    const sentPayloads: AnalyticsSendPayload[] = [];
    let shouldFail = true;

    const mockFetch = (async (_u: RequestInfo | URL, init?: RequestInit) => {
      sentPayloads.push(JSON.parse(String(init?.body)));
      if (shouldFail) throw new Error('Network offline');
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    const analytics = new OnboardingAnalytics({
      storage: mem,
      config: {
        enabled: true,
        endpoint: PROD_URL,
        minRetryIntervalMs: 1000,
        transport: new FetchAnalyticsTransport(PROD_URL, { fetchImpl: mockFetch })
      }
    });

    const first = await analytics.trackFirstInteraction('onboarding_completed');
    assert.equal(first.confirmed, false);
    assert.equal(sentPayloads.length, 1);
    const origEventId = first.event!.eventId;
    const origVisitorId = analytics.loadState().visitorId!;

    // Immediate retry within cooldown is throttled
    const tooSoon = await analytics.retryPendingIfNeeded();
    assert.equal(tooSoon.dispatched, false);
    assert.equal(tooSoon.reason, 'rate_limited');
    assert.equal(sentPayloads.length, 1);

    // Server comes back online -> retry sends EXACT same visitorId & eventId
    shouldFail = false;
    const retry = await analytics.retryPendingIfNeeded({ bypassCooldown: true });
    assert.equal(retry.dispatched, true);
    assert.equal(retry.confirmed, true);
    assert.equal(sentPayloads.length, 2);
    assert.equal(sentPayloads[1].eventId, origEventId);
    assert.equal(sentPayloads[1].visitorId, origVisitorId);
    assert.equal(analytics.loadState().recordedEvent?.confirmedByServer, true);

    // Late failure simulation: even if another instance had a slow failing request, confirmedByServer stays true
    let resolveSlowFail!: (r: Response) => void;
    const slowFailTransport: AnalyticsTransport = {
      send: () =>
        new Promise((resolve) => {
          resolveSlowFail = () => resolve({ confirmed: false, mode: 'remote', error: 'HTTP 503' });
        })
    };
    const tabB = new OnboardingAnalytics({
      storage: mem,
      config: { enabled: true, endpoint: PROD_URL, transport: slowFailTransport }
    });
    const dup = await tabB.retryPendingIfNeeded({ bypassCooldown: true });
    assert.equal(dup.dispatched, false);
    assert.equal(dup.confirmed, true);
    assert.equal(analytics.loadState().recordedEvent?.confirmedByServer, true);
    void resolveSlowFail;
  });

  // 11. Two simultaneous tabs + cross-tab opt-out
  await test('Two simultaneous tabs emit only one event; cross-tab opt-out blocks second tab', async () => {
    const shared = new MemoryStorage();
    let sends = 0;
    const slowOkTransport: AnalyticsTransport = {
      async send() {
        sends++;
        await new Promise((r) => setTimeout(r, 20));
        return { confirmed: true, mode: 'remote' };
      }
    };

    const tab1 = new OnboardingAnalytics({
      storage: shared,
      config: { enabled: true, endpoint: PROD_URL, transport: slowOkTransport }
    });
    const tab2 = new OnboardingAnalytics({
      storage: shared,
      config: { enabled: true, endpoint: PROD_URL, transport: slowOkTransport }
    });

    const [r1, r2] = await Promise.all([
      tab1.trackFirstInteraction('onboarding_completed'),
      tab2.trackFirstInteraction('onboarding_skipped')
    ]);
    assert.equal(sends, 1);
    assert.equal(Number(r1.dispatched) + Number(r2.dispatched), 1);

    // Cross-tab opt-out check
    const shared2 = new MemoryStorage();
    let sends2 = 0;
    const tA = new OnboardingAnalytics({ storage: shared2, config: { enabled: true, endpoint: PROD_URL } });
    const tB = new OnboardingAnalytics({
      storage: shared2,
      config: {
        enabled: true,
        endpoint: PROD_URL,
        transport: {
          async send() {
            sends2++;
            return { confirmed: true, mode: 'remote' };
          }
        }
      }
    });
    tA.setOptOut(true);
    const resB = await tB.trackFirstInteraction('onboarding_completed');
    assert.equal(resB.dispatched, false);
    assert.equal(resB.reason, 'opted_out');
    assert.equal(sends2, 0);
  });

  // 12. Unavailable persistent localStorage: onboarding works, analytics skips sending cleanly!
  await test('Unavailable persistent localStorage keeps onboarding working and skips analytics dispatch', async () => {
    const safe = new SafeStorage(new ThrowingStorage());
    assert.equal(safe.isPersistent, false);

    const store = new OnboardingStore({ storage: safe, totalSlides: 5 });
    let sends = 0;
    const analytics = new OnboardingAnalytics({
      storage: safe,
      config: {
        enabled: true,
        endpoint: PROD_URL,
        transport: {
          async send() {
            sends++;
            return { confirmed: true, mode: 'remote' };
          }
        }
      }
    });

    // Onboarding works normally in session memory
    assert.equal(store.shouldAutoOpen(), true);
    store.recordSlideProgress(1, false);
    const fin = store.finish('completed', false);
    assert.equal(fin.wasFirstCompletion, true);
    assert.equal(store.shouldAutoOpen(), false);

    // Analytics skips sending with zero network calls
    const tr = await analytics.trackFirstInteraction('onboarding_completed');
    assert.equal(tr.dispatched, false);
    assert.equal(tr.reason, 'storage_unavailable');
    assert.equal(sends, 0);
  });

  // 13. Replay & onboarding reset never create duplicate analytics event; local stub never confirms
  await test('Replay, new tour reset, and local stub never double-count or fake server confirmation', async () => {
    const mem = new MemoryStorage();
    const store = new OnboardingStore({ storage: mem, totalSlides: 5 });
    const stub = new LocalTestAnalyticsTransport();
    const analytics = new OnboardingAnalytics({
      storage: mem,
      config: { enabled: true, endpoint: null, transport: stub }
    });

    const fin = store.finish('skipped', false, '2026-12-28T09:00:00.000Z');
    assert.equal(fin.wasFirstCompletion, true);
    const t1 = await analytics.trackFirstInteraction('onboarding_skipped');
    assert.equal(t1.dispatched, true);
    assert.equal(t1.confirmed, false);
    assert.equal(stub.log.length, 1);

    // Replay from sidebar does NOT overwrite status or trigger new event
    const replay = store.finish('completed', true, '2026-12-28T12:00:00.000Z');
    assert.equal(replay.wasFirstCompletion, false);
    assert.equal(replay.state.status, 'skipped');
    assert.equal(replay.state.completedAt, '2026-12-28T09:00:00.000Z');

    // Resetting onboarding tour version does NOT erase live analytics record
    store.reset();
    const t2 = await analytics.trackFirstInteraction('onboarding_completed');
    assert.equal(t2.dispatched, false);
    assert.equal(t2.reason, 'already_recorded');
    assert.equal(stub.log.length, 1);
  });

  // 14. Disabled analytics via config never sends
  await test('Analytics disabled via config skips sending cleanly', async () => {
    const mem = new MemoryStorage();
    const stub = new LocalTestAnalyticsTransport();
    const analytics = new OnboardingAnalytics({
      storage: mem,
      config: { enabled: false, endpoint: PROD_URL, transport: stub }
    });
    const r = await analytics.trackFirstInteraction('onboarding_completed');
    assert.equal(r.dispatched, false);
    assert.equal(r.reason, 'disabled');
    assert.equal(stub.log.length, 0);
  });

  console.log(`=== KiberBAZA Onboarding & Live Analytics Test Suite (${passed}/${passed} passed) ===`);
  for (const line of results) console.log(' ', line);
  process.exit(0);
}

run().catch((err) => {
  console.error('Onboarding test suite FAILED:', err);
  process.exit(1);
});
