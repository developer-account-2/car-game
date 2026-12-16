// Device detection: reads the phone's GPU, memory, cores and screen, then
// decides the best graphics tier it can hold and the sharpest render scale
// for it. Tiers above what the device can hold are locked in Settings, while
// lower ones stay selectable.

const RANK = { low: 0, medium: 1, high: 2 };
export const TIERS = ['low', 'medium', 'high'];

/** Read the GPU name through a throwaway WebGL context. */
export function gpuName() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return String(name || '');
  } catch (err) {
    return '';
  }
}

/** GPU family -> tier guess (null when unknown). Pure, unit-tested. */
export function gpuTier(gpu) {
  const g = gpu.toLowerCase();
  if (/swiftshader|llvmpipe|software/.test(g)) return 'low';
  if (/apple|nvidia|geforce|radeon|intel\(r\) (arc|iris)|iris/.test(g)) return 'high';
  let m = g.match(/adreno[^0-9]*(\d{3})/);
  if (m) {
    const n = Number(m[1]);
    if (n >= 640 || (n >= 700)) return 'high';
    if (n >= 610) return 'medium';
    return 'low';
  }
  if (/immortalis|xclipse/.test(g)) return 'high';
  m = g.match(/mali-g(\d+)/);
  if (m) {
    const n = Number(m[1]);
    if (n >= 710 || (n >= 76 && n < 100)) return 'high';
    if (n >= 610 || (n >= 57 && n < 100)) return 'medium';
    return 'low';
  }
  if (/mali-t|powervr|sgx|videocore/.test(g)) return 'low';
  if (/maleoon/.test(g)) return 'medium';
  return null;
}

/**
 * Decide the tier and render scale for a device (pure, unit-tested).
 * @returns {{tier:string, gpu:string, scaleCap:number, mobile:boolean}}
 */
export function decideDevice({ gpu = '', memory = 4, cores = 4, dpr = 1, shortSide = 720, mobile = false } = {}) {
  let tier = gpuTier(gpu);
  if (!tier) tier = mobile ? (memory >= 6 && cores >= 8 ? 'medium' : 'low') : 'high';
  // Memory and core limits pull the tier down whatever the GPU says.
  if (memory <= 2 || cores <= 2) tier = 'low';
  else if (memory <= 3 && tier === 'high') tier = 'medium';
  // Sharpest scale the tier can push: render near the panel's own pixel
  // density, capped so a 1440p phone doesn't render 4x the pixels of 720p.
  const want = { low: 1.35, medium: 1.75, high: 2.25 }[tier];
  const pixelBudget = { low: 1.1e6, medium: 2.0e6, high: 3.3e6 }[tier];
  const longSide = shortSide * (mobile ? 2.1 : 1.7);
  const byBudget = Math.sqrt(pixelBudget / Math.max(1, shortSide * longSide));
  const scaleCap = Math.max(1, Math.min(dpr, want, byBudget));
  return { tier, gpu, scaleCap: Math.round(scaleCap * 100) / 100, mobile };
}

export function detectDevice() {
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const scr = typeof screen !== 'undefined' ? screen : { width: 1280, height: 720 };
  return decideDevice({
    gpu: gpuName(),
    memory: nav.deviceMemory || 4,
    cores: nav.hardwareConcurrency || 4,
    dpr: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    shortSide: Math.min(scr.width, scr.height),
    mobile: /Android|iPhone|iPad|Mobile/i.test(nav.userAgent || ''),
  });
}

/** A chosen tier never goes above what the device can hold. */
export function clampTier(name, deviceTier) {
  if (!name || !(name in RANK)) return deviceTier;
  return RANK[name] > RANK[deviceTier] ? deviceTier : name;
}

export function tierLocked(name, deviceTier) {
  return RANK[name] > RANK[deviceTier];
}
