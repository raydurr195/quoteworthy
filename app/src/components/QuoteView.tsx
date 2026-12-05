import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

/** Native preview of the customer quote HTML. */
export function QuoteView({ html }: { html: string }) {
  return <WebView originWhitelist={['*']} source={{ html }} style={styles.web} testID="quote-html" />;
}

const styles = StyleSheet.create({ web: { flex: 1, backgroundColor: '#fff' } });
