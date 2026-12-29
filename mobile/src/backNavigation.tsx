import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { BackHandler, PanResponder, Platform, View, type StyleProp, type ViewStyle } from 'react-native';

// One way back for the whole app (user request 2026-12-29). A screen says what
// "back" means with `useBackAction`; Android's back button or gesture and the
// iPhone's swipe from the left edge both run the action of the newest screen.
type Entry = { run: () => void };
const entries: Entry[] = [];

/** Runs the newest screen's back action. False when no screen has one. */
export function goBack(): boolean {
  const newest = entries[entries.length - 1];
  if (!newest) return false;
  newest.run();
  return true;
}

/**
 * Registers what "back" does while the caller is on screen; `null` registers nothing.
 * The place in line is kept across renders, so a screen that re-renders underneath
 * never takes back away from the one opened on top of it.
 */
export function useBackAction(action: (() => void) | null) {
  const latest = useRef(action);
  latest.current = action;
  const active = action !== null;
  useEffect(() => {
    if (!active) return undefined;
    const entry: Entry = { run: () => latest.current?.() };
    entries.push(entry);
    return () => {
      const index = entries.indexOf(entry);
      if (index >= 0) entries.splice(index, 1);
    };
  }, [active]);
}

const EDGE_WIDTH = 24;
const CLAIM_DISTANCE = 12;
const BACK_DISTANCE = 48;
const BACK_VELOCITY = 0.4;

/** A sideways drag to the right that began on the left edge, as iPhone's own back swipe does. */
export function startsBackSwipe(gesture: { dx: number; dy: number; moveX: number }) {
  return gesture.moveX - gesture.dx <= EDGE_WIDTH
    && gesture.dx > CLAIM_DISTANCE
    && gesture.dx > Math.abs(gesture.dy) * 1.5;
}

/** Wraps the app once. With no back action, Android closes the app as usual. */
export function BackNavigation({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', goBack);
    return () => subscription.remove();
  }, []);
  const swipe = useMemo(() => Platform.OS === 'ios' ? PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => entries.length > 0 && startsBackSwipe(gesture),
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dx > BACK_DISTANCE || gesture.vx > BACK_VELOCITY) goBack();
    },
  }).panHandlers : null, []);
  // VoiceOver's two-finger "escape" gesture goes back too.
  return <View {...swipe} onAccessibilityEscape={goBack} style={style}>{children}</View>;
}
