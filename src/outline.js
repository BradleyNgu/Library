import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const LAYER = 1;
const WIDTH = 3; // CSS pixels

/**
 * Draws a white line around one object's silhouette, on top of the finished picture.
 * Meshes that exist only on no layer at all are left out of the room but fill in the silhouette.
 */
export function createOutline(renderer, scene, camera) {
  const mask = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
  // Not a MeshBasicMaterial: that would mix in the colours of instanced meshes such as the baubles.
  const white = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      void main() {
        #include <begin_vertex>
        #include <project_vertex>
      }
    `,
    fragmentShader: 'void main() { gl_FragColor = vec4(1.); }',
  });
  const edge = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { mask: { value: mask.texture }, reach: { value: new THREE.Vector2() } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D mask;
      uniform vec2 reach;
      void main() {
        float near = 0.;
        for (int i = 0; i < 16; i++) {
          float a = float(i) * .3926991;
          vec2 d = vec2(cos(a), sin(a)) * reach;
          near = max(near, max(texture2D(mask, vUv + d).r, texture2D(mask, vUv + d * .5).r));
        }
        gl_FragColor = vec4(vec3(1.), near * (1. - texture2D(mask, vUv).r));
      }
    `,
  }));

  let current = null;
  const choose = (object) => {
    if (object === current) return;
    current?.traverse((m) => m.isMesh && m.layers.disable(LAYER));
    object?.traverse((m) => m.isMesh && m.layers.enable(LAYER));
    current = object;
  };

  return {
    resize() {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      mask.setSize(size.x, size.y);
      edge.material.uniforms.reach.value.set(WIDTH / size.x, WIDTH / size.y).multiplyScalar(renderer.getPixelRatio());
    },
    draw(object) {
      choose(object ?? null);
      if (!current) return;
      const { background } = scene;
      const layers = camera.layers.mask;
      scene.background = null;
      scene.overrideMaterial = white;
      camera.layers.set(LAYER);
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(mask);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = true;
      camera.layers.mask = layers;
      scene.overrideMaterial = null;
      scene.background = background;

      renderer.autoClear = false;
      edge.render(renderer);
      renderer.autoClear = true;
    },
  };
}
