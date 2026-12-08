import { registerSW } from 'virtual:pwa-register';

/**
 * A new deploy replaces the app code the next time this page is opened online.
 * Workout data stays in IndexedDB and is not part of the update.
 * iPhone does not push the new version while the app is closed.
 */
const update = registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    const check = () => {
      if (document.visibilityState === 'visible') void registration.update();
    };
    document.addEventListener('visibilitychange', check);
    window.setInterval(check, 60 * 60 * 1000);
  },
});

export { update };
