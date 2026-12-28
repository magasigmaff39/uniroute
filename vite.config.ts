import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
  ],
  server: {
    // PORT lets a second dev client run next to the default one (e.g. an IDE preview); Vite ignores it otherwise.
    port: Number(process.env.PORT) || 5173,
    // The React dev server forwards /api to the Express backend (npm run dev:server).
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET || 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
  preview: {
    proxy: {
      '/api': { target: process.env.VITE_PROXY_TARGET || 'http://127.0.0.1:3001', changeOrigin: true },
    },
  },
  build: {
    rolldownOptions: {
      output: {
        // React, the icons and the university base change less often than the app code: in files of their own
        // they stay in the browser cache across releases (the icons would otherwise scatter into dozens of tiny
        // files shared by the screens). Screens and dialogs are split by the lazy imports in App.tsx.
        codeSplitting: {
          groups: [
            { name: 'react', test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'icons', test: /[\\/]node_modules[\\/]lucide-react[\\/]/ },
            // The extended catalogue (basic records from the official registries) in a file of its own keeps both
            // halves of the base under the 500 kB mark; they download in parallel.
            { name: 'universities-extended', test: /[\\/]shared[\\/]data[\\/]universities[\\/]extended\.js$/ },
            { name: 'universities', test: /[\\/]shared[\\/]data[\\/]universities[\\/]/ },
            // The competition catalogue — the texts of more than a hundred competitions, which the planner and the
            // deadlines read from the first screen. In a file of its own it downloads in parallel with the app code
            // and keeps that code under the 500 kB mark.
            { name: 'competitions', test: /[\\/]shared[\\/]data[\\/]olympiads(\.js$|[\\/])/ },
            // The radar and the model behind it: on the title page and in the cabinet, so one cached file for both.
            { name: 'radar', test: /[\\/]src[\\/]components[\\/]radar[\\/]|[\\/]shared[\\/]logic[\\/](chance|match)\.js$/ },
          ],
        },
      },
    },
  },
})
