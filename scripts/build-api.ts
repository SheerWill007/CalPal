import { build } from 'esbuild'

/** Bundles the server into the single file Neon Functions expects. */
await build({
  entryPoints: ['server/index.ts'], outfile: 'dist-api/index.mjs', bundle: true, platform: 'node', target: 'node24', format: 'esm', minify: true, external: ['pg-native'],
  banner: { js: "import{createRequire as ___cr}from'module';import{fileURLToPath as ___f}from'url';import{dirname as ___d}from'path';const require=___cr(import.meta.url);const __filename=___f(import.meta.url);const __dirname=___d(__filename);" },
})
