import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Address of the app, for the link preview card (it must be absolute). The custom domain is the first CORS_EXTRA_ORIGINS
// (the same variable the backend uses); else Amplify's own address; empty on a laptop, where the relative path works.
const SITE =
  (process.env.CORS_EXTRA_ORIGINS ?? '').split(',').map((o) => o.trim().replace(/\/+$/, '')).find(Boolean) ??
  (process.env.AWS_BRANCH && process.env.AWS_APP_ID
    ? `https://${process.env.AWS_BRANCH.replace(/[^a-zA-Z0-9-]/g, '-')}.${process.env.AWS_APP_ID}.amplifyapp.com`
    : '')

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), { name: 'site-url', transformIndexHtml: (html) => html.replaceAll('__SITE__', SITE) }],
  // Shown in the app so it is easy to tell which version is open (Amplify provides the commit).
  define: {
    __BUILD__: JSON.stringify((process.env.AWS_COMMIT_ID ?? '').slice(0, 7) || 'local'),
    // Environment name shown in a ribbon: empty for production (main) and for local work, the branch name otherwise.
    __ENV__: JSON.stringify(process.env.AWS_BRANCH && process.env.AWS_BRANCH !== 'main' ? process.env.AWS_BRANCH : ''),
  },
})
