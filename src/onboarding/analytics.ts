/**
 * Privacy-first analytics module connected to Yandex Cloud Functions + YDB Serverless
 * strictly in production on https://kiberbaza.github.io/main/.
 *
 * Guarantees:
 * - Zero real network requests during local dev, localhost/127.0.0.1 preview, or non-production origins.
 * - Separate production storage key ('kiberbaza-analytics-live-v1') so legacy local stub records
 *   are NEVER resent; carries over legacy optOut preference once on first read.
 * - Strict one-time unique browser-profile counting protected by:
 *   - navigator.locks (when available) + storage re-read inside lock
 *   - BroadcastChannel cross-tab sync + in-flight mutex
 *   - permanent failure guard (HTTP 400/415 stops auto-retries)
 *   - late-response guards (cannot undo confirmedByServer or resurrect event after optOut)
 * - Skips network dispatch safely when persistent localStorage is unavailable.
 */

import { ONBOARDING_VERSION, SafeStorage, type StorageLike } from './storage.ts';
import type {
  AnalyticsConfig,
  AnalyticsPendingEvent,
  AnalyticsSendPayload,
  AnalyticsState,
  AnalyticsTransport,
  AnalyticsTransportResult,
  OnboardingAnalyticsEventName
} from './types.ts';

export const ANALYTICS_STORAGE_KEY = 'kiberbaza-analytics-live-v1';
export const LEGACY_ANALYTICS_STORAGE_KEY = 'kiberbaza-analytics-state';
export const ALLOWED_ANALYTICS_ORIGIN = 'https://kiberbaza.github.io';
export const ALLOWED_ANALYTICS_BASE_PATH = '/main/';

const BROADCAST_CHANNEL_NAME = 'kiberbaza-analytics-live-sync';
const FETCH_TIMEOUT_MS = 12_000;
const DEFAULT_MIN_RETRY_INTERVAL_MS = 15_000;
const DEFAULT_MAX_SESSION_RETRIES = 3;

export interface RuntimeLocationLike {
  origin: string;
  pathname: string;
}

/**
 * Real analytics network dispatch is allowed ONLY in production build
 * served on https://kiberbaza.github.io under project path /main/
 * (accepting /main, /main/, /main/index.html, and any # hash routes).
 */
export function isProductionAnalyticsRuntime(
  loc: RuntimeLocationLike | null | undefined,
  isProdBuild: boolean
): boolean {
  if (!isProdBuild || !loc) return false;
  if (loc.origin !== ALLOWED_ANALYTICS_ORIGIN) return false;
  const p = loc.pathname || '';
  return p === '/main' || p === '/main/' || p === '/main/index.html';
}

export function resolveProductionAnalyticsEndpoint(
  rawEndpoint: string | undefined | null,
  loc: RuntimeLocationLike | null | undefined,
  isProdBuild: boolean
): string | null {
  if (!isProductionAnalyticsRuntime(loc, isProdBuild)) return null;
  const trimmed = typeof rawEndpoint === 'string' ? rawEndpoint.trim() : '';
  if (!trimmed || !trimmed.startsWith('https://')) return null;
  return trimmed;
}

function generateOpaqueId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // Fallback below
  }
  const part = () => Math.floor((1 + Math.random()) * 0x10000000).toString(16).slice(1);
  return `kb-${Date.now().toString(36)}-${part()}-${part()}`;
}

function isStoragePersistent(storage: StorageLike, explicitPersistent?: boolean): boolean {
  if (typeof explicitPersistent === 'boolean') return explicitPersistent;
  if (storage instanceof SafeStorage) return storage.isPersistent;
  return true;
}

/**
 * Default local test transport used during local dev, localhost preview, and unit tests.
 * Never makes network calls and explicitly returns confirmed: false.
 */
export class LocalTestAnalyticsTransport implements AnalyticsTransport {
  readonly log: AnalyticsSendPayload[] = [];

  async send(payload: AnalyticsSendPayload): Promise<AnalyticsTransportResult> {
    this.log.push(payload);
    return {
      confirmed: false,
      mode: 'local_stub'
    };
  }
}

/**
 * Production HTTP transport for Yandex Cloud Functions receiver.
 * Enforces POST JSON, keepalive, credentials: omit, referrerPolicy: no-referrer,
 * redirect: error, 12s timeout with cleanup, and strict HTTP 200 + { ok: true }.
 */
export class FetchAnalyticsTransport implements AnalyticsTransport {
  private endpoint: string;
  private timeoutMs: number;
  private fetchImpl: typeof fetch;

  constructor(
    endpoint: string,
    options?: { timeoutMs?: number; fetchImpl?: typeof fetch }
  ) {
    this.endpoint = endpoint;
    this.timeoutMs = options?.timeoutMs ?? FETCH_TIMEOUT_MS;
    // Wrap globalThis.fetch so browsers never throw "TypeError: Illegal invocation"
    // from calling Window.fetch with `this` bound to FetchAnalyticsTransport.
    this.fetchImpl =
      options?.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  }

  async send(payload: AnalyticsSendPayload): Promise<AnalyticsTransportResult> {
    const cleanPayload: AnalyticsSendPayload = {
      eventId: payload.eventId,
      visitorId: payload.visitorId,
      eventName: payload.eventName,
      onboardingVersion: payload.onboardingVersion,
      timestamp: payload.timestamp
    };

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timerId =
      controller !== null
        ? setTimeout(() => {
            controller.abort();
          }, this.timeoutMs)
        : null;

    try {
      const doFetch = this.fetchImpl;
      const res = await doFetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanPayload),
        keepalive: true,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        signal: controller?.signal
      });

      const isPermanent = res.status === 400 || res.status === 415;
      if (res.status !== 200) {
        return {
          confirmed: false,
          mode: 'remote',
          status: res.status,
          permanentError: isPermanent,
          error: `HTTP ${res.status}`
        };
      }

      let parsed: unknown = null;
      try {
        parsed = await res.json();
      } catch {
        return {
          confirmed: false,
          mode: 'remote',
          status: res.status,
          error: 'Invalid JSON response'
        };
      }

      if (
        parsed &&
        typeof parsed === 'object' &&
        (parsed as { ok?: unknown }).ok === true
      ) {
        return {
          confirmed: true,
          mode: 'remote',
          status: res.status
        };
      }

      return {
        confirmed: false,
        mode: 'remote',
        status: res.status,
        error: 'Response ok !== true'
      };
    } catch (err) {
      const isAbort =
        err instanceof Error && (err.name === 'AbortError' || /abort/i.test(err.message));
      return {
        confirmed: false,
        mode: 'remote',
        error: isAbort
          ? 'Request timeout'
          : err instanceof Error
            ? err.message
            : String(err)
      };
    } finally {
      if (timerId !== null) clearTimeout(timerId);
    }
  }
}

export function createDefaultAnalyticsState(): AnalyticsState {
  return {
    optOut: false,
    visitorId: null,
    recordedEvent: null
  };
}

export interface TrackResult {
  dispatched: boolean;
  confirmed: boolean;
  reason:
    | 'disabled'
    | 'storage_unavailable'
    | 'opted_out'
    | 'already_recorded'
    | 'permanently_failed'
    | 'rate_limited'
    | 'in_flight'
    | 'sent_confirmed'
    | 'queued_unconfirmed'
    | 'transport_error';
  event: AnalyticsPendingEvent | null;
}

export class OnboardingAnalytics {
  private storage: StorageLike;
  private storageKey: string;
  private legacyStorageKey: string;
  private persistent: boolean;
  private config: AnalyticsConfig;
  private transport: AnalyticsTransport;
  private inFlight = false;
  private channel: BroadcastChannel | null = null;
  private peerLocked = false;
  private sessionRetryCount = 0;
  private migrated = false;

  constructor(options?: {
    storage?: StorageLike;
    storageKey?: string;
    legacyStorageKey?: string;
    isPersistent?: boolean;
    config?: Partial<AnalyticsConfig>;
  }) {
    this.storage = options?.storage ?? new SafeStorage();
    this.storageKey = options?.storageKey ?? ANALYTICS_STORAGE_KEY;
    this.legacyStorageKey = options?.legacyStorageKey ?? LEGACY_ANALYTICS_STORAGE_KEY;
    this.persistent = isStoragePersistent(this.storage, options?.isPersistent);
    this.config = {
      enabled: options?.config?.enabled ?? true,
      endpoint: options?.config?.endpoint ?? null,
      transport: options?.config?.transport,
      minRetryIntervalMs: options?.config?.minRetryIntervalMs ?? DEFAULT_MIN_RETRY_INTERVAL_MS,
      maxSessionRetries: options?.config?.maxSessionRetries ?? DEFAULT_MAX_SESSION_RETRIES
    };
    this.transport =
      this.config.transport ??
      (this.config.endpoint
        ? new FetchAnalyticsTransport(this.config.endpoint)
        : new LocalTestAnalyticsTransport());

    this.migrateLegacyOptOutIfNeeded();
    this.initBroadcastSync();
  }

  /**
   * One-time migration from legacy local-stub key ('kiberbaza-analytics-state'):
   * - Preserves optOut === true so user privacy choice is never lost.
   * - Explicitly ignores legacy recordedEvent / visitorId so stub events are NEVER resent.
   */
  private migrateLegacyOptOutIfNeeded(): void {
    if (this.migrated) return;
    this.migrated = true;
    if (this.storageKey === this.legacyStorageKey) return;

    const existingLive = this.storage.getItem(this.storageKey);
    if (existingLive !== null) return;

    const legacyRaw = this.storage.getItem(this.legacyStorageKey);
    if (!legacyRaw) return;
    try {
      const legacyParsed = JSON.parse(legacyRaw) as Partial<AnalyticsState>;
      if (legacyParsed && legacyParsed.optOut === true) {
        this.saveState({
          optOut: true,
          visitorId: null,
          recordedEvent: null
        });
      }
    } catch {
      // Ignore malformed legacy entry
    }
  }

  private initBroadcastSync(): void {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        this.channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        this.channel.onmessage = (ev: MessageEvent) => {
          if (ev.data?.type === 'event_claim') {
            this.peerLocked = true;
          } else if (ev.data?.type === 'event_release') {
            this.peerLocked = false;
          } else if (ev.data?.type === 'opt_out' && ev.data.optOut === true) {
            this.peerLocked = false;
          }
        };
      }
    } catch {
      this.channel = null;
    }
  }

  private async withCrossTabLock<T>(fn: () => Promise<T>): Promise<T> {
    try {
      const nav =
        typeof globalThis !== 'undefined'
          ? (globalThis as { navigator?: { locks?: { request?: (name: string, cb: () => Promise<T>) => Promise<T> } } }).navigator
          : undefined;
      if (nav?.locks && typeof nav.locks.request === 'function') {
        return await nav.locks.request(this.storageKey, fn);
      }
    } catch {
      // Fall back to in-tab mutex + storage re-read + BroadcastChannel
    }
    return await fn();
  }

  loadState(): AnalyticsState {
    this.migrateLegacyOptOutIfNeeded();
    const raw = this.storage.getItem(this.storageKey);
    if (!raw) return createDefaultAnalyticsState();
    try {
      const parsed = JSON.parse(raw) as Partial<AnalyticsState>;
      if (!parsed || typeof parsed !== 'object') return createDefaultAnalyticsState();
      return {
        optOut: Boolean(parsed.optOut),
        visitorId: typeof parsed.visitorId === 'string' ? parsed.visitorId : null,
        recordedEvent:
          parsed.recordedEvent && typeof parsed.recordedEvent === 'object'
            ? {
                eventId: String(parsed.recordedEvent.eventId || ''),
                eventName:
                  parsed.recordedEvent.eventName === 'onboarding_skipped'
                    ? 'onboarding_skipped'
                    : 'onboarding_completed',
                onboardingVersion: String(
                  parsed.recordedEvent.onboardingVersion || ONBOARDING_VERSION
                ),
                timestamp: String(parsed.recordedEvent.timestamp || ''),
                confirmedByServer: Boolean(parsed.recordedEvent.confirmedByServer),
                attempts: Number(parsed.recordedEvent.attempts || 0),
                lastError:
                  typeof parsed.recordedEvent.lastError === 'string'
                    ? parsed.recordedEvent.lastError
                    : null,
                permanentlyFailed: Boolean(parsed.recordedEvent.permanentlyFailed),
                lastAttemptAt:
                  typeof parsed.recordedEvent.lastAttemptAt === 'string'
                    ? parsed.recordedEvent.lastAttemptAt
                    : null
              }
            : null
      };
    } catch {
      return createDefaultAnalyticsState();
    }
  }

  private saveState(state: AnalyticsState): void {
    this.storage.setItem(this.storageKey, JSON.stringify(state));
  }

  isEnabled(): boolean {
    return this.config.enabled;
  }

  isRemoteActive(): boolean {
    return this.config.enabled && Boolean(this.config.endpoint);
  }

  isOptedOut(): boolean {
    return this.loadState().optOut;
  }

  /**
   * Updates opt-out preference across tabs.
   * - Turning opt-out ON removes any unconfirmed pending event immediately and prevents
   *   in-flight responses from resurrecting it (while preserving already-confirmed history intact).
   * - Turning opt-out OFF never sends events retroactively.
   */
  setOptOut(optOut: boolean): AnalyticsState {
    const nextOptOut = Boolean(optOut);
    const state = this.loadState();

    let nextVisitorId = state.visitorId;
    let nextRecordedEvent = state.recordedEvent;

    if (nextOptOut && nextRecordedEvent && !nextRecordedEvent.confirmedByServer) {
      nextRecordedEvent = null;
      nextVisitorId = null;
    }

    const next: AnalyticsState = {
      optOut: nextOptOut,
      visitorId: nextVisitorId,
      recordedEvent: nextRecordedEvent
    };
    this.saveState(next);

    try {
      this.channel?.postMessage({ type: 'opt_out', optOut: nextOptOut });
    } catch {
      // ignore broadcast errors
    }

    return next;
  }

  /**
   * Records a first-time onboarding completion/skip event for the current browser profile.
   * Guaranteed to emit at most ONE event per browser profile.
   */
  async trackFirstInteraction(
    eventName: OnboardingAnalyticsEventName,
    onboardingVersion: string = ONBOARDING_VERSION
  ): Promise<TrackResult> {
    if (!this.config.enabled) {
      return { dispatched: false, confirmed: false, reason: 'disabled', event: null };
    }

    if (!this.persistent) {
      return { dispatched: false, confirmed: false, reason: 'storage_unavailable', event: null };
    }

    if (this.inFlight || this.peerLocked) {
      return {
        dispatched: false,
        confirmed: false,
        reason: 'in_flight',
        event: this.loadState().recordedEvent
      };
    }

    return await this.withCrossTabLock(async () => {
      if (this.inFlight) {
        return {
          dispatched: false,
          confirmed: false,
          reason: 'in_flight',
          event: this.loadState().recordedEvent
        };
      }

      // Re-read storage freshly INSIDE lock to guard multi-tab races
      const state = this.loadState();
      if (state.optOut) {
        return { dispatched: false, confirmed: false, reason: 'opted_out', event: null };
      }

      if (state.recordedEvent) {
        return {
          dispatched: false,
          confirmed: state.recordedEvent.confirmedByServer,
          reason: 'already_recorded',
          event: state.recordedEvent
        };
      }

      this.inFlight = true;
      try {
        this.channel?.postMessage({ type: 'event_claim', eventName });
      } catch {
        // ignore broadcast errors
      }

      const visitorId = state.visitorId || generateOpaqueId();
      const eventRecord: AnalyticsPendingEvent = {
        eventId: generateOpaqueId(),
        eventName,
        onboardingVersion,
        timestamp: new Date().toISOString(),
        confirmedByServer: false,
        attempts: 0,
        lastError: null,
        permanentlyFailed: false,
        lastAttemptAt: null
      };

      // Persist claim synchronously BEFORE async transport
      this.saveState({
        optOut: false,
        visitorId,
        recordedEvent: eventRecord
      });

      try {
        return await this.dispatchStoredEvent(visitorId, eventRecord);
      } finally {
        this.inFlight = false;
        try {
          this.channel?.postMessage({ type: 'event_release' });
        } catch {
          // ignore
        }
      }
    });
  }

  /**
   * Safely retries an unconfirmed pending event with the EXACT same eventId and visitorId.
   * Respects enabled, persistent storage, optOut, inFlight, confirmedByServer,
   * permanent 400/415 failures, cooldown interval, and session retry cap.
   */
  async retryPendingIfNeeded(options?: { bypassCooldown?: boolean }): Promise<TrackResult> {
    if (!this.config.enabled) {
      return { dispatched: false, confirmed: false, reason: 'disabled', event: null };
    }
    if (!this.persistent) {
      return { dispatched: false, confirmed: false, reason: 'storage_unavailable', event: null };
    }
    if (this.inFlight || this.peerLocked) {
      return {
        dispatched: false,
        confirmed: false,
        reason: 'in_flight',
        event: this.loadState().recordedEvent
      };
    }

    return await this.withCrossTabLock(async () => {
      if (this.inFlight) {
        return {
          dispatched: false,
          confirmed: false,
          reason: 'in_flight',
          event: this.loadState().recordedEvent
        };
      }

      const state = this.loadState();
      if (state.optOut) {
        return { dispatched: false, confirmed: false, reason: 'opted_out', event: null };
      }
      if (!state.recordedEvent || !state.visitorId) {
        return { dispatched: false, confirmed: false, reason: 'already_recorded', event: null };
      }
      if (state.recordedEvent.confirmedByServer) {
        return {
          dispatched: false,
          confirmed: true,
          reason: 'already_recorded',
          event: state.recordedEvent
        };
      }
      if (state.recordedEvent.permanentlyFailed) {
        return {
          dispatched: false,
          confirmed: false,
          reason: 'permanently_failed',
          event: state.recordedEvent
        };
      }

      const maxRetries = this.config.maxSessionRetries ?? DEFAULT_MAX_SESSION_RETRIES;
      if (this.sessionRetryCount >= maxRetries) {
        return {
          dispatched: false,
          confirmed: false,
          reason: 'rate_limited',
          event: state.recordedEvent
        };
      }

      const minInterval = this.config.minRetryIntervalMs ?? DEFAULT_MIN_RETRY_INTERVAL_MS;
      if (!options?.bypassCooldown && minInterval > 0 && state.recordedEvent.lastAttemptAt) {
        const lastTs = Date.parse(state.recordedEvent.lastAttemptAt);
        if (Number.isFinite(lastTs) && Date.now() - lastTs < minInterval) {
          return {
            dispatched: false,
            confirmed: false,
            reason: 'rate_limited',
            event: state.recordedEvent
          };
        }
      }

      this.inFlight = true;
      this.sessionRetryCount++;
      try {
        return await this.dispatchStoredEvent(state.visitorId, state.recordedEvent);
      } finally {
        this.inFlight = false;
      }
    });
  }

  private async dispatchStoredEvent(
    visitorId: string,
    record: AnalyticsPendingEvent
  ): Promise<TrackResult> {
    const payload: AnalyticsSendPayload = {
      eventId: record.eventId,
      visitorId,
      eventName: record.eventName,
      onboardingVersion: record.onboardingVersion,
      timestamp: record.timestamp
    };

    const attemptIso = new Date().toISOString();

    try {
      const result = await this.transport.send(payload);
      const latest = this.loadState();

      // Guard 1: If user opted out while request was in flight, do NOT resurrect pending record
      if (latest.optOut && !latest.recordedEvent?.confirmedByServer) {
        return { dispatched: true, confirmed: false, reason: 'opted_out', event: null };
      }

      // Guard 2: Never let a late failure downgrade an already confirmed real event
      if (latest.recordedEvent?.confirmedByServer) {
        return {
          dispatched: true,
          confirmed: true,
          reason: 'sent_confirmed',
          event: latest.recordedEvent
        };
      }

      const confirmed = Boolean(result.confirmed && result.mode === 'remote');
      const permanentlyFailed = Boolean(!confirmed && result.permanentError);

      const updated: AnalyticsPendingEvent = {
        ...record,
        attempts: Math.max(record.attempts, latest.recordedEvent?.attempts ?? 0) + 1,
        confirmedByServer: confirmed,
        permanentlyFailed,
        lastAttemptAt: attemptIso,
        lastError: confirmed ? null : (result.error ?? null)
      };

      this.saveState({
        optOut: latest.optOut,
        visitorId,
        recordedEvent: updated
      });

      return {
        dispatched: true,
        confirmed,
        reason: confirmed
          ? 'sent_confirmed'
          : permanentlyFailed
            ? 'permanently_failed'
            : 'queued_unconfirmed',
        event: updated
      };
    } catch (err) {
      const latest = this.loadState();

      if (latest.optOut && !latest.recordedEvent?.confirmedByServer) {
        return { dispatched: true, confirmed: false, reason: 'opted_out', event: null };
      }

      if (latest.recordedEvent?.confirmedByServer) {
        return {
          dispatched: true,
          confirmed: true,
          reason: 'sent_confirmed',
          event: latest.recordedEvent
        };
      }

      const updated: AnalyticsPendingEvent = {
        ...record,
        attempts: Math.max(record.attempts, latest.recordedEvent?.attempts ?? 0) + 1,
        confirmedByServer: false,
        permanentlyFailed: Boolean(record.permanentlyFailed),
        lastAttemptAt: attemptIso,
        lastError: err instanceof Error ? err.message : String(err)
      };

      this.saveState({
        optOut: latest.optOut,
        visitorId,
        recordedEvent: updated
      });

      return {
        dispatched: true,
        confirmed: false,
        reason: 'transport_error',
        event: updated
      };
    }
  }

  reset(): AnalyticsState {
    this.peerLocked = false;
    this.inFlight = false;
    this.sessionRetryCount = 0;
    this.storage.removeItem(this.storageKey);
    return createDefaultAnalyticsState();
  }

  destroy(): void {
    try {
      this.channel?.close();
    } catch {
      // ignore
    }
    this.channel = null;
  }
}
