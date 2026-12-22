import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.dimwit.game',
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
      launchShowDuration: 0,
      launchAutoHide: false,
      backgroundColor: '#08070e',
      showSpinner: false,
    },
  },
};

export default config;
