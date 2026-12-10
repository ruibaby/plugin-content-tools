import { viteConfig } from '@halo-dev/ui-plugin-bundler-kit/vite';
import path from 'node:path';
import UnoCSS from 'unocss/vite';
import Icons from 'unplugin-icons/vite';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

export default viteConfig({
  format: 'esm',
  targetHaloVersion: '2.28.0-beta.2',
  vite: {
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
    plugins: [
      Icons({
        compiler: 'vue3',
      }),
      UnoCSS({
        configFile: './uno.config.ts',
        mode: "vue-scoped"
      }),
      nodePolyfills(),
    ],
  },
});
