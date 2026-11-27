/**
 * Debug Panel State & Diagnostics Controller (src/debug/debugPanel.js)
 */
export function createDebugState() {
  return {
    wireframe: false,
    doubleSide: false,
    disableFrustumCulling: false,
    disableLod: false,
    showNormals: false,
    showBoundingBoxes: false,
    showColliders: false,
    lodDebug: false,
    shaderErrors: [],
  };
}

export function recordShaderError(state, msg) {
  if (!state || !msg) return;
  if (state.shaderErrors.length < 64) {
    state.shaderErrors.push(String(msg));
  }
}
