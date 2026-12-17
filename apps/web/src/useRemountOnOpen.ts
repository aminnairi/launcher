import { useState } from 'react';

/**
 * Returns a key that increments every time `open` transitions false -> true.
 * Use it as the `key` of a drawer's inner content so the subtree unmounts/
 * remounts on each opening and reloads with fresh, actual information
 * (while staying mounted during the close animation).
 */
export const useRemountOnOpen = (open: boolean): number => {
  const [mountKey, setMountKey] = useState(0);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setMountKey((previous) => previous + 1);
  }
  return mountKey;
};
