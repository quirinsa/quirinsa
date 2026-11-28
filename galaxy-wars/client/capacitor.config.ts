import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.quirinsa.galaxywars',
  appName: 'Galaxy Wars',
  webDir: 'dist',
  backgroundColor: '#02030a',
  ios: { contentInset: 'never', allowsLinkPreview: false },
  android: { allowMixedContent: true },
  server: {
    // Allow ws:// to a LAN dev server; use wss:// in production.
    cleartext: true,
    androidScheme: 'https',
  },
  plugins: {
    StatusBar: { overlaysWebView: true, style: 'DARK' },
    SplashScreen: { launchShowDuration: 900, launchAutoHide: true, backgroundColor: '#02030a', showSpinner: false },
  },
};

export default config;
