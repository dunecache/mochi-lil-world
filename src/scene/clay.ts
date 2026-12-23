import * as THREE from "three";

THREE.ColorManagement.enabled = true;

export const srgb = (hex: string) => new THREE.Color().setStyle(hex, THREE.SRGBColorSpace);

interface ClayOptions extends THREE.MeshPhysicalMaterialParameters {
  hex?: string;
  wrap?: number;
  gloss?: number;
}

/**
 * Soft-clay material from the Mochi showcase workspace:
 *  - wrapped N.L so the shadow side rolls off gently
 *  - diffuse never exceeds the base albedo, so fully lit clay is the palette hex
 *  - grazing-angle specular is capped, keeping silhouettes clean without post-processing
 */
export function createClay({ hex, wrap = 0.45, gloss = 0.05, ...params }: ClayOptions = {}) {
  const mat = new THREE.MeshPhysicalMaterial({
    roughness: 0.75,
    metalness: 0,
    specularIntensity: 0.25,
    ...params,
  });
  if (hex) mat.color.copy(srgb(hex));

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWrap = { value: wrap };
    shader.uniforms.uSpecMax = { value: gloss };

    const lights = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      /float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);\s*vec3 irradiance/,
      `float wrapped = saturate( ( dot( geometryNormal, directLight.direction ) + uWrap ) / ( 1.0 + uWrap ) );
	float dotNL = pow( wrapped, 1.0 + uWrap );

	vec3 irradiance`,
    );
    if (import.meta.env.DEV && !lights.includes("uWrap")) {
      console.warn("clay: three.js light chunk changed, wrap disabled");
    }

    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uWrap, uSpecMax;")
      .replace("#include <lights_physical_pars_fragment>", lights)
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `
        vec3 clayTone = totalDiffuse;
        #ifndef USE_MAP
          vec3 light = clamp( totalDiffuse / max( diffuse, vec3( 0.004 ) ), 0.0, 1.0 );
          clayTone = diffuse * pow( light, 1.0 + 0.85 * ( 1.0 - diffuse ) );
        #endif
        outgoingLight = min( clayTone + min( totalSpecular, vec3( uSpecMax ) ), vec3( 1.0 ) ) + totalEmissiveRadiance;
        #include <opaque_fragment>`,
      );
  };
  // One program per map / colour variant; wrap and gloss are uniforms.
  mat.customProgramCacheKey = () => "clay-storybook-v1";
  return mat;
}
