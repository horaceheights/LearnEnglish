import { StyleSheet, Text, View } from 'react-native';

import { useConnectivity } from '../hooks/useConnectivity';
import { deviceHelpLanguage } from '../learnerLanguages';
import { ui } from '../uiText';

export function ConnectivityBanner() {
  const isOffline = useConnectivity();
  if (!isOffline) return null;

  return (
    <View accessible accessibilityLiveRegion="assertive" accessibilityRole="alert" style={styles.banner}>
      <Text style={styles.text}>
        {ui(deviceHelpLanguage(), 'Sin conexión. El audio guardado sigue disponible. Si falta audio, pausaremos la actividad hasta poder cargarlo.')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { backgroundColor: '#7d2f2a', paddingHorizontal: 14, paddingVertical: 8 },
  text: { color: '#fff', fontSize: 13, fontWeight: '800', textAlign: 'center' },
});
