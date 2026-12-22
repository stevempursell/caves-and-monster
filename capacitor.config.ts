import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.stevepursell.dimwit',
  appName: 'Dimwit',
  webDir: 'dist',
  backgroundColor: '#08070e',
  ios: {
    contentInset: 'never',
    backgroundColor: '#08070e',
    scrollEnabled: false,
    allowsLinkPreview: false,
  },
  plugins: {
    SplashScreen: {
      // nativeBoot() hides it once the title is drawn. 0 would skip it and show an empty screen while the
      // page loads. The limit only matters if that hide never comes; keep it longer than the slowest load
      launchShowDuration: 30000,
      launchAutoHide: true,
      backgroundColor: '#08070e',
      showSpinner: false,
    },
  },
};

export default config;
