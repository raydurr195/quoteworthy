import { StyleSheet, View } from 'react-native';

/** Web preview: sandboxed iframe carrying the quote HTML. */
export function QuoteView({ html }: { html: string }) {
  return (
    <View style={styles.wrap}>
      <iframe title="Customer quote" srcDoc={html} style={{ border: 0, width: '100%', height: '100%', background: '#fff' }} data-testid="quote-html" sandbox="allow-same-origin" />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { flex: 1 } });
