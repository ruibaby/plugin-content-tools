import { viteConfig } from '@halo-dev/ui-plugin-bundler-kit/vite';
import vueJsx from '@vitejs/plugin-vue-jsx';
import path from 'node:path';
import Icons from 'unplugin-icons/vite';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

export default viteConfig({
  format: 'esm',
  targetHaloVersion: '2.28.0',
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
      vueJsx(),
      nodePolyfills(),
    ],
  },
});
