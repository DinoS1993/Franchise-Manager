/**
 * Capacitor configuration for Google Play (Android 16 / API 36) packaging.
 * On Windows PC with npm internet access:
 *   npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/app
 *   npm run build && npx cap add android && npx cap sync android
 */
const config = {
  appId: 'com.franchisemanager.multisport',
  appName: 'Franchise Manager',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
