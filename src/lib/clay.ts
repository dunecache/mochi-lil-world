import * as THREE from 'three'

THREE.ColorManagement.enabled = true

/** Visible to the main camera, skipped by the contact-shadow camera (which only renders layer 0). */
export const NO_CONTACT_LAYER = 1

/** Hex string -> working-space colour, always read as sRGB. */
export const srgb = (hex: string) => new THREE.Color().setStyle(hex, THREE.SRGBColorSpace)

/** Shared by every clay material. */
const shared = {
  /** 0 = lit clay, 1 = unlit base colour (exact hex on screen). */
  uFlat: { value: 0 },
  uGhost: { value: srgb('#F1E6D6') },
  /** Extra soft light from all sides. 0 on the character sheet, raised on the island so Mochi stays bright from every angle. */
  uFill: { value: 0 },
}
export const setFlat = (v: number) => {
  shared.uFlat.value = v
}
export const setFill = (v: number) => {
  shared.uFill.value = v
}
export const getFlat = () => shared.uFlat.value

export interface ClayMaterial extends THREE.MeshPhysicalMaterial {
  userData: { fade: { value: number }; part?: string }
}

interface ClayOptions extends THREE.MeshPhysicalMaterialParameters {
  hex?: string
  /** How far light wraps past the terminator. Stands in for subsurface scattering. */
  wrap?: number
  /** Ceiling for specular radiance. */
  gloss?: number
}

/**
 * MeshPhysicalMaterial with a soft-clay diffuse term:
 *  - wrapped N.L so the shadow side rolls off gently
 *  - shadows shift towards the base hue rather than grey
 *  - `uFlat` crossfades to the raw base colour for palette checks
 *  - `fade` ghosts the part while another one is isolated
 */
export function createClay({ hex, wrap = 0.45, gloss = 0.05, ...params }: ClayOptions = {}): ClayMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    roughness: 0.75,
    metalness: 0,
    specularIntensity: 0.25,
    ...params,
  }) as ClayMaterial
  if (hex) mat.color.copy(srgb(hex))
  mat.userData.fade = { value: 0 }

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFlat = shared.uFlat
    shader.uniforms.uGhost = shared.uGhost
    shader.uniforms.uFill = shared.uFill
    shader.uniforms.uFade = mat.userData.fade
    shader.uniforms.uWrap = { value: wrap }
    shader.uniforms.uSpecMax = { value: gloss }

    const lights = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      // three's build strips blank lines, so match on tokens rather than exact whitespace
      /float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);\s*vec3 irradiance/,
      `float wrapped = saturate( ( dot( geometryNormal, directLight.direction ) + uWrap ) / ( 1.0 + uWrap ) );
	float dotNL = pow( wrapped, 1.0 + uWrap );

	vec3 irradiance`,
    )
    if (import.meta.env.DEV && !lights.includes('uWrap')) console.warn('clay: three.js light chunk changed, wrap disabled')

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFlat, uFill, uFade, uWrap, uSpecMax;\nuniform vec3 uGhost;')
      .replace('#include <lights_physical_pars_fragment>', lights)
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        vec3 baseTone = diffuse;
        #ifdef USE_MAP
          baseTone = diffuseColor.rgb;
        #endif
        // Clay never exceeds its own albedo by much: caps grazing-angle specular so silhouettes
        // stay clean under MSAA and only deliberately bright sparkles reach the bloom pass.
        // Shadows deepen towards the material's own hue instead of grey (cheap subsurface look).
        // Fully lit clay has light = 1, so the palette hex is untouched there.
        vec3 clayTone = totalDiffuse;
        #ifndef USE_MAP
          vec3 light = clamp( totalDiffuse / max( diffuse, vec3( 0.004 ) ) + uFill, 0.0, 1.0 );
          clayTone = diffuse * pow( light, 1.0 + 0.85 * ( 1.0 - diffuse ) );
        #endif
        outgoingLight = clamp( clayTone + min( totalSpecular, vec3( uSpecMax ) ), 0.0, 1.0 ) + totalEmissiveRadiance;
        outgoingLight = mix( outgoingLight, baseTone, uFlat );
        float ghostLight = mix( clamp( dot( totalDiffuse, vec3( 0.3333 ) ) / max( dot( diffuseColor.rgb, vec3( 0.3333 ) ), 0.02 ), 0.0, 1.0 ), 1.0, uFlat );
        outgoingLight = mix( outgoingLight, uGhost * mix( 0.72, 1.0, ghostLight ), uFade );
        #include <opaque_fragment>`,
      )
  }
  // One program per map / colour variant; wrap and fade are uniforms.
  mat.customProgramCacheKey = () => 'clay-v4'
  return mat
}
