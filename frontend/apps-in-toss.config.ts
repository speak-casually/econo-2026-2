import { defineConfig } from '@apps-in-toss/web-framework/config'
import { APP_NAME } from './src/lib/tossApp.ts'

// The Apps in Toss bundle: `npm run build:toss` builds the site into dist-toss and packs it as <appName>.ait.
export default defineConfig({
  appName: APP_NAME,
  webBundleDir: 'dist-toss',
  // Toss draws the back button, so the app bar has none of its own (Layout).
  navigationBar: { withBackButton: true, withHomeButton: false },
  webView: { allowsInlineMediaPlayback: true, bounces: false },
  permissions: [
    { name: 'clipboard', access: 'write' },
    { name: 'photos', access: 'read' },
  ],
})
