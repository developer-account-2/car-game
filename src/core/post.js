// Optional post-processing: HDR render → subtle bloom → ACES tone mapping.
// When disabled the renderer draws straight to the screen (tone mapping is
// then applied by the materials as before), which is the cheapest path.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// Final grade in display space: filmic contrast, a little less saturation
// (the cartoon look is mostly over-saturated colour), warm highlights /
// cool shadows, a vignette and radial speed blur that grows with speed.
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uBlur: { value: 0 }, uSat: { value: 0.9 }, uContrast: { value: 1.08 }, uVig: { value: 0.32 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uBlur, uSat, uContrast, uVig; varying vec2 vUv;
    void main() {
      vec2 c = vec2(0.5, 0.56);
      vec2 d = vUv - c;
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      if (uBlur > 0.001) {
        // Radial blur toward the vanishing point; the centre stays sharp.
        float k = uBlur * smoothstep(0.08, 0.55, length(d));
        vec3 acc = col;
        for (int i = 1; i < 6; i++) acc += texture2D(tDiffuse, vUv - d * k * float(i) * 0.012).rgb;
        col = acc / 6.0;
      }
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);
      col = (col - 0.5) * uContrast + 0.5;
      col += vec3(0.018, 0.006, -0.014) * smoothstep(0.45, 1.0, l) + vec3(-0.012, 0.0, 0.016) * (1.0 - smoothstep(0.0, 0.35, l));
      col *= 1.0 - uVig * smoothstep(0.35, 0.95, length(d * vec2(1.0, 0.8)) * 1.35);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

export class Post {
  constructor(renderer, scene, camera, { bloom = false, msaa = 0 } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.msaa = msaa;
    this.enabled = false;
    this.composer = null;
    this.setBloom(bloom);
  }

  build() {
    const r = this.renderer;
    const size = r.getSize(new THREE.Vector2());
    const pr = r.getPixelRatio();
    const rt = new THREE.WebGLRenderTarget(size.x * pr, size.y * pr, { type: THREE.HalfFloatType, samples: this.msaa });
    this.composer = new EffectComposer(r, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // Half-resolution bloom; only emissives/sun above ~1.0 radiance glow.
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.32, 0.45, 1.0);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
  }

  /** Speed (m/s) and nitro drive the radial blur. */
  setMotion(speed, boost = 0) {
    if (!this.grade) return;
    // Speed blur smeared the whole view on phones; only a hint while on nitro.
    const b = boost * 0.25;
    const u = this.grade.uniforms.uBlur;
    u.value += (b - u.value) * 0.1;
  }

  setBloom(on) {
    this.enabled = !!on;
    if (this.enabled && !this.composer) this.build();
    if (this.composer) this.resize();
  }

  /** Call after renderer size or pixel ratio changes. */
  resize() {
    if (!this.composer) return;
    const size = this.renderer.getSize(new THREE.Vector2());
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(size.x, size.y);
  }

  render(dt) {
    const info = this.renderer.info;
    if (this.enabled) {
      // Count every pass of the frame (scene + bloom + output) in renderer.info.
      info.autoReset = false;
      info.reset();
      this.composer.render(dt);
    } else {
      info.autoReset = true;
      this.renderer.render(this.scene, this.camera);
    }
  }
}
