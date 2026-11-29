/**
 * Quality Presets & Performance Tier Definitions (src/core/quality.js)
 */
export const QUALITY_PRESETS = {
  low: {
    label: 'Low',
    pixelRatioCap: 1.0,
    shadows: false,
    shadowMapSize: 512,
    postfx: false,
    ssao: false,
    pom: false,
    texMasonrySize: 256,
    texStreetSize: 256,
    texHeroSize: 512,
    lod0Dist: 20,
    lod1Dist: 48,
  },
  medium: {
    label: 'Medium',
    pixelRatioCap: 1.0,
    shadows: true,
    shadowMapSize: 1024,
    postfx: true,
    ssao: false,
    pom: false,
    texMasonrySize: 512,
    texStreetSize: 256,
    texHeroSize: 512,
    lod0Dist: 30,
    lod1Dist: 68,
  },
  high: {
    label: 'High',
    pixelRatioCap: 1.0,
    shadows: true,
    shadowMapSize: 1024,
    postfx: true,
    ssao: false,
    pom: false,
    texMasonrySize: 512,
    texStreetSize: 512,
    texHeroSize: 1024,
    lod0Dist: 40,
    lod1Dist: 92,
  },
  ultra: {
    label: 'Ultra',
    pixelRatioCap: 1.5,
    shadows: true,
    shadowMapSize: 2048,
    postfx: true,
    ssao: true,
    pom: true,
    texMasonrySize: 1024,
    texStreetSize: 1024,
    texHeroSize: 2048,
    lod0Dist: 75,
    lod1Dist: 165,
  },
};

export function getQualityPreset(quality = 'high') {
  return QUALITY_PRESETS[quality] || QUALITY_PRESETS.high;
}
