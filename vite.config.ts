import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {execFileSync} from 'child_process';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

/** Last commit (short hash + date), or the build time when git isn't available. */
function appVersion(): {id: string; date: string} {
  try {
    const out = execFileSync('git', ['log', '-1', '--abbrev=7', '--format=%h %cI'], {
      cwd: __dirname,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const [id, date] = out.trim().split(' ');
    if (id && date) return {id, date};
  } catch {
    /* not a git checkout */
  }
  const date = new Date().toISOString();
  return {id: date.slice(0, 16).replace(/\D/g, ''), date};
}

export default defineConfig(() => {
  const version = appVersion();
  return {
    define: {__APP_VERSION__: JSON.stringify(version)},
    plugins: [
      react(),
      tailwindcss(),
      // Lets an open page ask the server which version is live (see VersionBadge).
      {
        name: 'emit-version',
        apply: 'build',
        generateBundle() {
          this.emitFile({type: 'asset', fileName: 'version.json', source: JSON.stringify(version)});
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
