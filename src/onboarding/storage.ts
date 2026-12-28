/**
 * Versioned Onboarding state persistence with safe in-memory fallback
 * when localStorage is unavailable or blocked.
 *
 * Stored independently from:
 * - analytics unique-visitor state (src/onboarding/analytics.ts)
 * - future "What's New" release version flags
 */

import type {
  OnboardingCompletionMethod,
  OnboardingState,
  OnboardingStatus
} from './types.ts';

export const ONBOARDING_STORAGE_KEY = 'kiberbaza-onboarding-state';
export const ONBOARDING_VERSION = '1.0';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class SafeStorage implements StorageLike {
  private memory = new Map<string, string>();
  private backing: StorageLike | null;

  constructor(backing?: StorageLike | null) {
    if (backing !== undefined) {
      this.backing = probeStorage(backing);
    } else {
      this.backing = detectLocalStorage();
    }
  }

  get isPersistent(): boolean {
    return this.backing !== null;
  }

  getItem(key: string): string | null {
    if (this.backing) {
      try {
        return this.backing.getItem(key);
      } catch {
        this.backing = null;
      }
    }
    return this.memory.has(key) ? this.memory.get(key)! : null;
  }

  setItem(key: string, value: string): void {
    this.memory.set(key, value);
    if (this.backing) {
      try {
        this.backing.setItem(key, value);
      } catch {
        this.backing = null;
      }
    }
  }

  removeItem(key: string): void {
    this.memory.delete(key);
    if (this.backing) {
      try {
        this.backing.removeItem(key);
      } catch {
        this.backing = null;
      }
    }
  }
}

function probeStorage(storage: StorageLike | null): StorageLike | null {
  if (!storage) return null;
  try {
    const probeKey = '__kiberbaza_probe__';
    storage.setItem(probeKey, '1');
    storage.removeItem(probeKey);
    return storage;
  } catch {
    return null;
  }
}

function detectLocalStorage(): StorageLike | null {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) return null;
    return probeStorage(globalThis.localStorage ?? null);
  } catch {
    return null;
  }
}

export function createDefaultOnboardingState(
  version: string = ONBOARDING_VERSION
): OnboardingState {
  return {
    version,
    status: 'not_started',
    currentSlide: 0,
    completedAt: null,
    completionMethod: null
  };
}

function isValidStatus(value: unknown): value is OnboardingStatus {
  return (
    value === 'not_started' ||
    value === 'in_progress' ||
    value === 'completed' ||
    value === 'skipped'
  );
}

export class OnboardingStore {
  private storage: StorageLike;
  private version: string;
  private storageKey: string;
  private totalSlides: number;

  constructor(options?: {
    storage?: StorageLike;
    version?: string;
    storageKey?: string;
    totalSlides?: number;
  }) {
    this.storage = options?.storage ?? new SafeStorage();
    this.version = options?.version ?? ONBOARDING_VERSION;
    this.storageKey = options?.storageKey ?? ONBOARDING_STORAGE_KEY;
    this.totalSlides = options?.totalSlides ?? 5;
  }

  load(): OnboardingState {
    const raw = this.storage.getItem(this.storageKey);
    if (!raw) return createDefaultOnboardingState(this.version);
    try {
      const parsed = JSON.parse(raw) as Partial<OnboardingState>;
      if (!parsed || typeof parsed !== 'object') {
        return createDefaultOnboardingState(this.version);
      }
      const status: OnboardingStatus = isValidStatus(parsed.status)
        ? parsed.status
        : 'not_started';
      const slideIdx =
        typeof parsed.currentSlide === 'number' && Number.isFinite(parsed.currentSlide)
          ? Math.max(0, Math.min(this.totalSlides - 1, Math.floor(parsed.currentSlide)))
          : 0;
      const method: OnboardingCompletionMethod | null =
        parsed.completionMethod === 'completed' || parsed.completionMethod === 'skipped'
          ? parsed.completionMethod
          : null;
      return {
        version: typeof parsed.version === 'string' ? parsed.version : this.version,
        status,
        currentSlide: slideIdx,
        completedAt: typeof parsed.completedAt === 'string' ? parsed.completedAt : null,
        completionMethod: method
      };
    } catch {
      return createDefaultOnboardingState(this.version);
    }
  }

  save(state: OnboardingState): void {
    this.storage.setItem(this.storageKey, JSON.stringify(state));
  }

  /**
   * Returns true if onboarding should automatically open on page load.
   * Already completed or skipped users will NOT see it automatically again.
   */
  shouldAutoOpen(): boolean {
    const state = this.load();
    return state.status === 'not_started' || state.status === 'in_progress';
  }

  /**
   * Resume index for users who closed the tab mid-onboarding.
   * For replay or first open, starts at 0.
   */
  getResumeSlideIndex(): number {
    const state = this.load();
    if (state.status === 'in_progress') {
      return Math.max(0, Math.min(this.totalSlides - 1, state.currentSlide));
    }
    return 0;
  }

  /**
   * Records current slide progress ONLY during an active initial onboarding run.
   * Replay runs never mutate the original completion status or date.
   */
  recordSlideProgress(slideIndex: number, isReplay: boolean): OnboardingState {
    const state = this.load();
    if (isReplay || state.status === 'completed' || state.status === 'skipped') {
      return state;
    }
    const clamped = Math.max(0, Math.min(this.totalSlides - 1, Math.floor(slideIndex)));
    const next: OnboardingState = {
      ...state,
      version: this.version,
      status: 'in_progress',
      currentSlide: clamped
    };
    this.save(next);
    return next;
  }

  /**
   * Completes or skips onboarding.
   * Returns { state, wasFirstCompletion } so callers know whether an analytics
   * first-visit event may be dispatched.
   */
  finish(
    method: OnboardingCompletionMethod,
    isReplay: boolean,
    nowIso: string = new Date().toISOString()
  ): { state: OnboardingState; wasFirstCompletion: boolean } {
    const current = this.load();

    // Never overwrite original completion status or timestamp on replay or repeat calls
    if (isReplay || current.status === 'completed' || current.status === 'skipped') {
      return { state: current, wasFirstCompletion: false };
    }

    const next: OnboardingState = {
      version: this.version,
      status: method,
      currentSlide: 0,
      completedAt: nowIso,
      completionMethod: method
    };
    this.save(next);
    return { state: next, wasFirstCompletion: true };
  }

  reset(): OnboardingState {
    this.storage.removeItem(this.storageKey);
    return createDefaultOnboardingState(this.version);
  }
}
