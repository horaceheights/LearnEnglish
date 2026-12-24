import { Modal, StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { API_BASE_URL } from '../config';
import { neoSameOrigin } from '../neoWebView';

// The call screen's own dark background, so the status and navigation areas match the page.
const CALL_BACKGROUND = '#0b0f14';
type Props = { url: string; title: string; onClose: () => void };
/**
 * Neo inside the app: the server's Neo page, a video-call screen, fills the whole screen.
 * The page hangs up and asks to close through `postMessage('close')`; Android's back button closes too.
 * Loaded only on builds that carry the web view.
 */
export function NeoPracticeScreen({ url, title, onClose }: Props) {
  const { WebView } = require('react-native-webview') as typeof import('react-native-webview');
  return <Modal animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen" statusBarTranslucent visible>
    <SafeAreaProvider><SafeAreaView accessibilityLabel={title} style={styles.page}>
      <WebView source={{ uri: url }} style={styles.web} originWhitelist={['https://*']}
        allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} mediaCapturePermissionGrantType="grant"
        javaScriptEnabled domStorageEnabled incognito cacheEnabled={false} setSupportMultipleWindows={false}
        bounces={false} overScrollMode="never"
        onShouldStartLoadWithRequest={request => neoSameOrigin(request.url, API_BASE_URL)}
        onMessage={event => { if (event.nativeEvent.data === 'close') onClose(); }}
        onError={onClose} onHttpError={onClose} />
    </SafeAreaView></SafeAreaProvider>
  </Modal>;
}
const styles = StyleSheet.create({
  page: { backgroundColor: CALL_BACKGROUND, flex: 1 },
  web: { backgroundColor: CALL_BACKGROUND, flex: 1 },
});
