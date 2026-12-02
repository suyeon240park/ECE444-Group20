import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { Dimensions, type ViewInstance } from 'react-native';

import { barFillDelay, barInView } from '../motionRules';

type WindowRect = { y: number; height: number };

/**
 * What a page's scroll view tells the things inside it: where it is in the window, and a call
 * each time it scrolls or changes size, so they can measure themselves and see if they show.
 */
export type ViewportTracker = {
  subscribe(listener: () => void): () => void;
  /** The scroll view's place in the window, or null before it is known. */
  rect(): WindowRect | null;
  /** The delay for a bar that just came into view; see barFillDelay. */
  claimFillDelay(onOpen: boolean): number;
};

const TrackerContext = createContext<ViewportTracker | null>(null);
/** False inside a screen that stays mounted but hidden under another one. */
const ActiveContext = createContext(true);

type Measurable = {
  measureInWindow?: (callback: (x: number, y: number, width: number, height: number) => void) => void;
};

/**
 * The tracker for one scroll view, with the handlers to give it. Pass `onScroll` and `onLayout`
 * (and `onContentSizeChange`) to the scroll view and wrap its content in <ViewportProvider>.
 */
export function useViewportTracker(scrollRef: RefObject<unknown>) {
  const [state] = useState(() => {
    const listeners = new Set<() => void>();
    let rect: WindowRect | null = null;
    let lastStart: number | null = null;
    const notify = () => listeners.forEach((listener) => listener());
    const tracker: ViewportTracker = {
      subscribe(listener) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      rect: () => rect,
      claimFillDelay(onOpen) {
        const now = Date.now();
        const delay = barFillDelay(now, lastStart, onOpen);
        lastStart = now + delay;
        return delay;
      },
    };
    const measure = () => {
      const node = scrollRef.current as Measurable | null;
      const fallback = () => {
        rect = { y: 0, height: Dimensions.get('window').height };
        notify();
      };
      if (!node?.measureInWindow) {
        fallback();
        return;
      }
      node.measureInWindow((_x, y, _width, height) => {
        if (height > 0) {
          rect = { y, height };
          notify();
        } else {
          fallback();
        }
      });
    };
    return { tracker, notify, measure };
  });
  return {
    tracker: state.tracker,
    onScroll: state.notify,
    onLayout: state.measure,
    onContentSizeChange: state.notify,
  };
}

export function ViewportProvider({
  tracker,
  children,
}: {
  tracker: ViewportTracker;
  children: ReactNode;
}) {
  return <TrackerContext.Provider value={tracker}>{children}</TrackerContext.Provider>;
}

/** Marks a screen as shown or hidden, so what is inside a hidden one never counts as in view. */
export function ViewportActive({ active, children }: { active: boolean; children: ReactNode }) {
  return <ActiveContext.Provider value={active}>{children}</ActiveContext.Provider>;
}

/**
 * Calls `onInView(delay)` once, the first time enough of `ref` is inside the tracked scroll
 * view while its screen is shown. `delay` is how long to wait before moving, so bars that come
 * into view together go one after another, and those on screen as the page opens wait for their
 * card. With no tracked scroll view around it, it is called at once with `fallbackDelay`, so
 * nothing waits forever. `enabled` false: never called (e.g. already done another way).
 */
export function useFirstInView(
  ref: RefObject<ViewInstance | null>,
  enabled: boolean,
  fallbackDelay: number,
  onInView: (delay: number) => void,
) {
  const tracker = useContext(TrackerContext);
  const active = useContext(ActiveContext);
  const done = useRef(false);
  // Only the first measurement after mount counts as "on screen as the page opened".
  const firstMeasure = useRef(true);
  const callback = useRef(onInView);
  callback.current = onInView;

  useEffect(() => {
    if (done.current || !enabled) {
      return;
    }
    if (!tracker) {
      done.current = true;
      callback.current(fallbackDelay);
      return;
    }
    if (!active) {
      return;
    }
    let cancelled = false;
    let frame: number | null = null;
    const fire = (onOpen: boolean) => {
      done.current = true;
      unsubscribe();
      callback.current(tracker.claimFillDelay(onOpen));
    };
    // Measured on the next frame, so a burst of scroll events costs one measurement.
    const check = () => {
      if (frame !== null) {
        return;
      }
      frame = requestAnimationFrame(() => {
        frame = null;
        const node = ref.current as Measurable | null;
        if (!node?.measureInWindow) {
          fire(firstMeasure.current);
          return;
        }
        node.measureInWindow((_x, y, _width, height) => {
          if (cancelled || done.current) {
            return;
          }
          const onOpen = firstMeasure.current;
          firstMeasure.current = false;
          const view = tracker.rect() ?? { y: 0, height: Dimensions.get('window').height };
          if (barInView(y, height, view.y, view.height)) {
            fire(onOpen);
          }
        });
      });
    };
    const unsubscribe = tracker.subscribe(check);
    check();
    return () => {
      cancelled = true;
      if (frame !== null) {
        cancelAnimationFrame(frame);
      }
      unsubscribe();
    };
  }, [tracker, active, enabled]);
}
