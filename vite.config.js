import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { createContactApp } from './server/contact.mjs'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'SMTP_')
  function mountContact(server) {
    server.middlewares.use(createContactApp(env))
  }
  return {
    plugins: [react(), {
      name: 'karo-contact',
      configureServer: mountContact,
      configurePreviewServer: mountContact,
    }],
  }
})
