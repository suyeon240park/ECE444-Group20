import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

/**
 * Web only: gives every open screen its own browser history entry, so the browser's Back does
 * the same as the app's. `onBack(depth)` is asked to go back until `depth` screens are open and
 * returns false to stay. Forward can't reopen a closed screen, so it is undone.
 */
export function useBrowserHistory(depth: number, onBack: (depth: number) => boolean) {
  const wanted = useRef(depth);
  /** The number of screens the browser's current entry stands for. */
  const current = useRef(1);
  /** True while a history.go() of ours is on its way; its popstate is not the person's. */
  const moving = useRef(false);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  wanted.current = depth;

  useEffect(() => {
    if (Platform.OS !== 'web') {
      return;
    }
    window.history.replaceState({ screens: 1 }, '');

    const move = (delta: number) => {
      moving.current = true;
      window.history.go(delta);
    };
    const onPopState = (event: PopStateEvent) => {
      if (moving.current) {
        moving.current = false;
        sync(wanted.current, current, moving);
        return;
      }
      const target = (event.state as { screens?: number } | null)?.screens ?? 1;
      const delta = current.current - target;
      if (delta < 0) {
        move(delta);
      } else if (delta > 0) {
        if (onBackRef.current(target)) {
          current.current = target;
        } else {
          move(delta);
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Declared after the effect above, so on the first render the base entry already exists.
  useEffect(() => {
    if (Platform.OS === 'web') {
      sync(depth, current, moving);
    }
  }, [depth]);
}

/** Make the browser's entries match the open screens, unless a move is still on its way. */
function sync(wanted: number, current: { current: number }, moving: { current: boolean }) {
  if (moving.current) {
    return;
  }
  while (current.current < wanted) {
    current.current += 1;
    window.history.pushState({ screens: current.current }, '');
  }
  if (current.current > wanted) {
    const delta = wanted - current.current;
    current.current = wanted;
    moving.current = true;
    window.history.go(delta);
  }
}
