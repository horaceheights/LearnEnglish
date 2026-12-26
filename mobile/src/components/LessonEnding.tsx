import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';

import type { CoachMessage } from '../hooks/useLessonCoach';
import type { SectionHostVoice } from '../sectionHost';
import { colors, elevation, radii, spacing } from '../theme';
import { SectionHost, type HostPart } from './SectionHost';

const WAITING = require('../../assets/mascots/soft3d/listening-02.png');
/** How long the result waits for the live message before the recorded one speaks. */
const COACH_WAIT_MS = 8_000;
const AFTER_CELEBRATION_MS = 1_800;

/**
 * The squirrel closes the lesson (user decision 2026-12-26): the live coach when it
 * answered in time, otherwise the recorded closing. Whichever starts, stays.
 */
export function LessonEnding({ live, recorded, celebrated, active, size, row }: {
  live: CoachMessage | null; recorded: SectionHostVoice; celebrated: boolean; active: boolean; size: number; row: boolean;
}) {
  const [voice, setVoice] = useState<SectionHostVoice | null>(null);
  const waiting = live?.status === 'loading';
  useEffect(() => {
    if (voice) return;
    if (!waiting) {
      setVoice(live?.status === 'ready' ? live.voice : recorded);
      return;
    }
    const timer = setTimeout(() => setVoice(recorded), COACH_WAIT_MS);
    return () => clearTimeout(timer);
  }, [live, recorded, voice, waiting]);
  const parts = useMemo<HostPart[]>(() => voice ? [{ voice, poses: ['celebrating', 'pointing', 'waving'] }] : [], [voice]);
  if (parts.length) return <SectionHost active={active} chime={false} delayMs={celebrated ? AFTER_CELEBRATION_MS : undefined}
    parts={parts} row={row} size={size} />;
  return <View style={styles.waiting}>
    <View style={styles.bubble}><ActivityIndicator color={colors.teal[600]} /></View>
    <Image accessible={false} resizeMode="contain" source={WAITING} style={{ height: size, width: size }} />
  </View>;
}

const styles = StyleSheet.create({
  waiting: { alignItems: 'center', gap: spacing.lg, width: '100%' },
  bubble: { backgroundColor: colors.surface.card, borderRadius: radii.lg, padding: spacing.lg, width: '100%', ...elevation.card },
});
