import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { practiceDays, scheduleAccountSync } from '../accountSync';
import { progressScope } from '../accountSession';
import { activeTick, crossesGoal, localDay, practiceSeconds } from '../practiceTime';
import type { TargetLanguage } from '../uiText';

const SAVE_EVERY_SECONDS = 15;

/** Counts active lesson time for one target language (2026-11-28). Time stops in
 * the background and after a minute without a tap. Returns `touch` for the lesson
 * frame and `goalReached`, which turns true once when today's goal is crossed. */
export function usePracticeTimer(userId: string | undefined, target: TargetLanguage | null, dailyMinutes: number | undefined) {
  const [goalReached, setGoalReached] = useState(false);
  const lastTouch = useRef(Date.now());
  const lastTick = useRef(Date.now());
  const unsaved = useRef(0);
  const todayTotal = useRef<number | null>(null);
  const touch = useCallback(() => { lastTouch.current = Date.now(); return false; }, []);

  useEffect(() => {
    if (!userId || !target || !dailyMinutes) return;
    const scope = progressScope(userId);
    let cancelled = false;
    void practiceDays.load(scope).then(entries => {
      if (!cancelled) todayTotal.current = practiceSeconds(entries, target, localDay()) + unsaved.current;
    });
    const save = () => {
      const seconds = unsaved.current;
      if (seconds <= 0) return;
      unsaved.current = 0;
      void practiceDays.record(scope, target, localDay(), seconds).then(() => scheduleAccountSync());
    };
    const timer = setInterval(() => {
      const now = Date.now();
      const elapsed = (now - lastTick.current) / 1000;
      lastTick.current = now;
      const counted = activeTick(elapsed, (now - lastTouch.current) / 1000, AppState.currentState === 'active');
      if (!counted) return;
      unsaved.current += counted;
      if (todayTotal.current !== null) {
        const before = todayTotal.current;
        todayTotal.current += counted;
        if (crossesGoal(before, todayTotal.current, dailyMinutes)) setGoalReached(true);
      }
      if (unsaved.current >= SAVE_EVERY_SECONDS) save();
    }, 1000);
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') save();
      else { lastTick.current = Date.now(); lastTouch.current = Date.now(); }
    });
    return () => { cancelled = true; clearInterval(timer); subscription.remove(); save(); };
  }, [dailyMinutes, target, userId]);

  return { touch, goalReached };
}
