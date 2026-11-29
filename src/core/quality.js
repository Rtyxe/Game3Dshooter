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
    lod0Dist: 28,
    lod1Dist: 65,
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
    texStreetSize: 512,
    texHeroSize: 1024,
    lod0Dist: 44,
    lod1Dist: 92,
  },
  high: {
    label: 'High',
    pixelRatioCap: 1.25,
    shadows: true,
    shadowMapSize: 2048,
    postfx: true,
    ssao: false,
    pom: false,
    texMasonrySize: 1024,
    texStreetSize: 512,
    texHeroSize: 1024,
    lod0Dist: 58,
    lod1Dist: 120,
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
    lod0Dist: 82,
    lod1Dist: 170,
  },
};

export function getQualityPreset(quality = 'high') {
  return QUALITY_PRESETS[quality] || QUALITY_PRESETS.high;
}
