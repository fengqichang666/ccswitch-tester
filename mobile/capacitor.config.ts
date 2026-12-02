import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'local.ccswitch.tester.mobile',
  appName: 'CCSwitch Tester',
  webDir: 'dist',
  server: { androidScheme: 'https' },
};

export default config;
