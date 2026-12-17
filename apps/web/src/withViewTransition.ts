import { flushSync } from 'react-dom';

/**
 * Runs `update` inside a View Transition so the browser can morph elements
 * sharing a `view-transition-name` (e.g. a folder tile into its dialog).
 * Falls back to a plain update where the API is unavailable or the user
 * prefers reduced motion. `flushSync` makes React commit the new state
 * before the transition captures the "after" snapshot.
 */
const withViewTransition = (update: () => void): void => {
  const doc = document as Document & {
    startViewTransition?: (callback: () => void) => unknown;
  };
  if (
    typeof doc.startViewTransition !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    update();
    return;
  }
  doc.startViewTransition(() => {
    flushSync(update);
  });
};

export default withViewTransition;
