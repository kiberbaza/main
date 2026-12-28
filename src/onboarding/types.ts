/**
 * Reusable types for interactive multi-slide onboarding and future "What's New" tours.
 * Slide content & deck versioning are decoupled from the modal shell and analytics state.
 */

export type OnboardingStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped';

export type OnboardingCompletionMethod = 'completed' | 'skipped';

export interface OnboardingState {
  version: string;
  status: OnboardingStatus;
  currentSlide: number;
  completedAt: string | null;
  completionMethod: OnboardingCompletionMethod | null;
}

export type OnboardingAnalyticsEventName = 'onboarding_completed' | 'onboarding_skipped';

export interface AnalyticsPendingEvent {
  eventId: string;
  eventName: OnboardingAnalyticsEventName;
  onboardingVersion: string;
  timestamp: string;
  confirmedByServer: boolean;
  attempts: number;
  lastError: string | null;
  permanentlyFailed?: boolean;
  lastAttemptAt?: string | null;
}

export interface AnalyticsState {
  optOut: boolean;
  visitorId: string | null;
  recordedEvent: AnalyticsPendingEvent | null;
}

export interface AnalyticsSendPayload {
  eventId: string;
  visitorId: string;
  eventName: OnboardingAnalyticsEventName;
  onboardingVersion: string;
  timestamp: string;
}

export interface AnalyticsTransportResult {
  confirmed: boolean;
  mode: 'remote' | 'local_stub';
  status?: number;
  permanentError?: boolean;
  error?: string;
}

export interface AnalyticsTransport {
  send(payload: AnalyticsSendPayload): Promise<AnalyticsTransportResult>;
}

export interface AnalyticsConfig {
  enabled: boolean;
  endpoint: string | null;
  transport?: AnalyticsTransport;
  minRetryIntervalMs?: number;
  maxSessionRetries?: number;
}

export interface SlideAnimationController {
  start(): void;
  pause(): void;
  resume(): void;
  replay(): void;
  destroy(): void;
}

export interface SlideMountContext {
  stageEl: HTMLElement;
  reducedMotion: boolean;
  onReplayVisibilityChange: (visible: boolean) => void;
}

export interface TourSlideConfig {
  id: string;
  title: string;
  description: string;
  authorSign?: string;
  primaryCta: string;
  showSkip: boolean;
  supportsReplay?: boolean;
  mountStage: (ctx: SlideMountContext) => SlideAnimationController;
}

export interface TourDeckConfig {
  deckId: string;
  version: string;
  ariaLabel: string;
  slides: TourSlideConfig[];
}
