import { Modal, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { API_BASE_URL } from '../config';
import { neoSameOrigin } from '../neoWebView';
import { colors, spacing } from '../theme';
import { AppText, Button } from '../ui';

type Props = { url: string; title: string; closeLabel: string; onClose: () => void };
/** Neo inside the app: the server's Neo page in a full-screen web view. Loaded only on builds that carry the web view. */
export function NeoPracticeScreen({ url, title, closeLabel, onClose }: Props) {
  const { WebView } = require('react-native-webview') as typeof import('react-native-webview');
  return <Modal animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen" statusBarTranslucent visible>
    <SafeAreaProvider><SafeAreaView style={styles.page}>
      <View style={styles.bar}>
        <AppText accessibilityRole="header" numberOfLines={1} style={styles.title} variant="bodyStrong">{title}</AppText>
        <Button label={closeLabel} onPress={onClose} variant="ghost" />
      </View>
      <WebView source={{ uri: url }} style={styles.web} originWhitelist={['https://*']}
        allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} mediaCapturePermissionGrantType="grant"
        javaScriptEnabled domStorageEnabled incognito cacheEnabled={false} setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={request => neoSameOrigin(request.url, API_BASE_URL)}
        onError={onClose} onHttpError={onClose} />
    </SafeAreaView></SafeAreaProvider>
  </Modal>;
}
const styles = StyleSheet.create({
  page: { backgroundColor: colors.surface.page, flex: 1 },
  bar: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm, justifyContent: 'space-between', paddingHorizontal: spacing.md },
  title: { flex: 1 },
  web: { backgroundColor: colors.surface.page, flex: 1 },
});
