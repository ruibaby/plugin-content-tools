import presetHaloDesignTokens from '@halo-dev/design-tokens/unocss';
import { defineConfig, presetWind4, transformerCompileClass } from 'unocss';

const wind4 = presetWind4({
  variablePrefix: 'content-tools-',
  dark: {
    dark: '[data-theme="dark"]',
  },
  preflights: {
    reset: false,
  },
});

// vue-scoped mode scopes preflights, so the theme variables must target the
// component subtree instead of :root.
for (const preflight of wind4.preflights ?? []) {
  if (preflight.layer !== 'theme' || !preflight.getCSS) {
    continue;
  }

  const getCSS = preflight.getCSS;
  preflight.getCSS = (context) => getCSS(context)?.replaceAll(':root, :host', '*');
}

export default defineConfig({
  theme: {
    animation: {
      keyframes: {
        'content-tools-spin': '{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}',
      },
    },
  },
  presets: [wind4, presetHaloDesignTokens({ preset: 'wind4' })],
  outputToCssLayers: {
    cssLayerName: (layer) =>
      layer === 'default'
        ? 'halo-plugins.content-tools.utilities'
        : `halo-plugins.content-tools.${layer}`,
  },
  transformers: [transformerCompileClass()],
});
