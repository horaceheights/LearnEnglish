import { Image, StyleSheet, type ImageSourcePropType } from 'react-native';

import { lessonOptionImageSource } from '../lessonImageSources';
import type { ProhibitAnchor } from '../prohibitSign';
import { speakerAnchor } from '../speakerBubble';
import type { TeachingClock } from '../types';
import { ProhibitSign } from './ProhibitSign';
import { SpeakerBubble } from './SpeakerBubble';
import { TeachingClocks } from './TeachingClocks';

const THREE_BY_TWO_ASPECT_RATIO = 3 / 2;
const ASPECT_RATIO_TOLERANCE = 0.005;

export function OptionMediaImage({
  accessibilityLabel,
  imageUrl,
  poster = false,
  sourceOverride,
  onLoad,
  clockCues,
  speakerRole,
  speaking = false,
  prohibitSign = null,
  visible,
}: {
  accessibilityLabel?: string;
  imageUrl: string;
  poster?: boolean;
  sourceOverride?: ImageSourcePropType;
  onLoad?: () => void;
  clockCues?: TeachingClock[];
  /** Who is talking in this photo now; a bubble marks them, alone or with others. */
  speakerRole?: string | null;
  speaking?: boolean;
  /** The prohibit sign over the forbidden action, and the blink that rings with its buzzer. */
  prohibitSign?: { anchor: ProhibitAnchor; blinkKey: number } | null;
  /** The part of the photo's width that shows, when its frame is cropped (a photo pair). */
  visible?: readonly [number, number];
}) {
  const source = sourceOverride ?? lessonOptionImageSource(imageUrl);
  const resolvedSource = Image.resolveAssetSource(source);
  const sourceIsThreeByTwo = Boolean(
    resolvedSource?.width
      && resolvedSource?.height
      && Math.abs((resolvedSource.width / resolvedSource.height) - THREE_BY_TWO_ASPECT_RATIO)
        <= ASPECT_RATIO_TOLERANCE,
  );
  // Published A1 option art is normalized to a reviewed 3:2 variant and fills
  // every option frame. Contain remains only as a safe fallback for an
  // unexpected legacy ratio, never as the normal catalog policy.
  const shouldContain = !sourceIsThreeByTwo;

  return (
    <><Image
      accessible={Boolean(accessibilityLabel)}
      accessibilityIgnoresInvertColors
      accessibilityLabel={accessibilityLabel}
      resizeMode={shouldContain ? 'contain' : 'cover'}
      source={source}
      onLoad={onLoad}
      style={[styles.fill, poster ? styles.poster : null]}
    /><TeachingClocks cues={clockCues} />
    {sourceIsThreeByTwo && prohibitSign ? <ProhibitSign anchor={prohibitSign.anchor} blinkKey={prohibitSign.blinkKey} /> : null}
    {sourceIsThreeByTwo ? <SpeakerBubble anchor={speakerAnchor(imageUrl, speakerRole)} speaking={speaking} visible={visible} /> : null}</>
  );
}

const styles = StyleSheet.create({
  fill: { height: '100%', width: '100%' },
  poster: { zIndex: 1 },
});
