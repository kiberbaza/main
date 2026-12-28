/**
 * Lazy-loaded entry point for Onboarding UI + interactive slides + styles.
 * Returning users never download or parse this chunk unless they click "Знакомство с сайтом".
 */

import '../styles/onboarding.css';
import { ONBOARDING_DECK } from './slides';
import { initOnboardingModal, type OnboardingController } from './OnboardingModal';
import type { OnboardingStore } from './storage';
import type { OnboardingAnalytics } from './analytics';

export function mountOnboardingExperience(params: {
  dialog: HTMLDialogElement;
  store: OnboardingStore;
  analytics: OnboardingAnalytics;
  appShell?: HTMLElement | null;
}): OnboardingController {
  return initOnboardingModal({
    dialog: params.dialog,
    deck: ONBOARDING_DECK,
    store: params.store,
    analytics: params.analytics,
    appShell: params.appShell
  });
}
