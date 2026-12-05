import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { color } from '@/theme/tokens';

export type ExportResult = { ok: true; uri: string | null } | { ok: false; message: string };

/**
 * An installed PWA has no browser chrome, so a window opened from it has no back button, no
 * address bar and no tab strip — without this the only way out of the print view is to kill the
 * app. Hidden from the print itself, and fixed so it survives scrolling a long quote.
 */
const DISMISS_BAR = `<div id="close-bar" style="position:fixed;top:0;left:0;right:0;display:flex;justify-content:flex-end;padding:8px;background:${color.bg};border-bottom:1px solid ${color.line};z-index:2147483647">
<button onclick="window.close()" style="font:600 15px/1 -apple-system,Helvetica,Arial,sans-serif;color:${color.ink};background:${color.surface};border:1px solid ${color.line};border-radius:999px;padding:12px 20px;min-height:44px">Done</button>
</div>
<style>body{padding-top:68px}@media print{#close-bar{display:none}body{padding-top:40px}}</style>`;

/** Native: render to PDF and open the share sheet. Web: open a print dialog. */
export async function exportQuote(html: string, fileTitle: string): Promise<ExportResult> {
  try {
    if (Platform.OS === 'web') {
      const w = typeof window !== 'undefined' ? window.open('', '_blank') : null;
      if (!w) return { ok: false, message: 'Your browser blocked the print window. Allow pop-ups and try again.' };
      w.document.open();
      w.document.write(html.replace('</body>', `${DISMISS_BAR}</body>`));
      w.document.close();
      w.document.title = fileTitle;
      w.focus();
      setTimeout(() => w.print(), 250);
      return { ok: true, uri: null };
    }
    const { uri } = await Print.printToFileAsync({ html, base64: false });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: fileTitle });
    }
    return { ok: true, uri };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Could not create the PDF.' };
  }
}
