import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cratesquad.demo',
  appName: 'Crate Squad',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0b1020',
  },
};

export default config;
