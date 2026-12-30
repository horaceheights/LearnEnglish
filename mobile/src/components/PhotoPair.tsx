import { StyleSheet, View } from 'react-native';

import { PAIR_WINDOWS } from '../photoPair';
import { OptionMediaImage } from './OptionMediaImage';

/** Both photos of a two-part line, each with its own bubble; only the part being said moves. */
export function PhotoPair({ images, speakerRole, speakingPart }: {
  images: [string, string];
  speakerRole?: string | null;
  speakingPart: number | null;
}) {
  return (
    <View style={styles.row}>
      {images.map((imageUrl, part) => {
        const [left, right] = PAIR_WINDOWS[part];
        const share = right - left;
        return (
          <View key={part} style={[styles.pane, { flex: share }]}>
            {/* The whole 3:2 photo at the pane's height, moved so that only its window shows. */}
            <View style={[styles.photo, { left: `${-100 * left / share}%`, width: `${100 / share}%` }]}>
              <OptionMediaImage
                imageUrl={imageUrl}
                speakerRole={speakerRole}
                speaking={speakingPart === part}
                visible={PAIR_WINDOWS[part]}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { backgroundColor: '#fffdf8', flexDirection: 'row', gap: 4, height: '100%', width: '100%' },
  pane: { height: '100%', overflow: 'hidden' },
  photo: { height: '100%', position: 'absolute', top: 0 },
});
