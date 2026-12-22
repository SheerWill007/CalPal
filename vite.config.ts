import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const proxy = { '/api': `http://127.0.0.1:${process.env.API_PORT ?? 8787}` }
export default defineConfig({ plugins: [react()], server: { proxy }, preview: { proxy } })
