import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.f7developer.orbitalfoundry',
  appName: 'Orbital Foundry',
  webDir: 'dist',
  backgroundColor: '#EEF2F6',
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
