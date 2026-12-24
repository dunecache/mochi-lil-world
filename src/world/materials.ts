import * as THREE from 'three'
import { srgb } from '../lib/clay'
import { STARS, shoreline, zoneById } from './layout'

/** Uniforms shared by everything on the island, written once per frame. */
export const air = {
  uTime: { value: 0 },
  /** Mochi's position; w = 1 while he is out walking. Grass leans away from him. */
  uMochi: { value: new THREE.Vector4(0, -99, 0, 0) },
  /** Where the haze begins. Moves out with the camera, so the island is never lost in it. */
  uMist: { value: 95 },
  /** Wind strength from the environment sim; scales every foliage gust. */
  uWind: { value: 0.8 },
  /** Smooth underwater camera blend (0 = above surface, 1 = fully underwater). */
  uUnderwater: { value: 0 },
  /** Active underwater volume fog/depth tint. */
  uUnderwaterColor: { value: srgb('#419FB0') },
  /** Depth-dependent sunlight attenuation (1 above water -> ~0.32 in luminous depths). */
  uDepthSun: { value: 1 },
  /** Depth-dependent bioluminescence accent multiplier (0 above water -> 1 in deep/caverns). */
  uBiolum: { value: 0 },
  /** Live above-water fog colour maintained by Climate, so underwater transitions restore it cleanly. */
  aboveFog: srgb('#E6F3EE'),
}

export const PALETTE = {
  grass: '#B4DE93',
  sky: '#BFE6F5',
  haze: '#E6F3EE',
  water: '#9FD8E8',
  shallow: '#C6EFE8',
  foam: '#FFFDF6',
}

const grove = zoneById.grove.at

const AMBIENCE = /* glsl */ `
  varying vec3 vIsland;
  uniform float uTime;
  // Soft pools of colour in the air: cooler under the mushrooms, lilac around the starry island,
  // and slow cloud shadows crossing the grass.
  vec3 ambience( vec3 p ) {
    float cool = 1.0 - smoothstep( 6.0, 14.0, distance( p.xz, vec2( ${grove[0].toFixed(1)}, ${grove[1].toFixed(1)} ) ) );
    float lilac = ( 1.0 - smoothstep( 7.0, 17.0, distance( p.xz, vec2( ${STARS.x.toFixed(1)}, ${STARS.z.toFixed(1)} ) ) ) ) * smoothstep( 7.0, 12.0, p.y );
    float shade = sin( p.x * 0.052 + uTime * 0.05 + sin( p.z * 0.04 ) * 1.3 ) * sin( p.z * 0.047 - uTime * 0.037 + 1.0 );
    vec3 tint = mix( vec3( 1.0 ), vec3( 0.88, 0.985, 1.03 ), cool );
    tint = mix( tint, vec3( 1.0, 0.98, 1.03 ), lilac );
    return tint * ( 1.0 - 0.09 * smoothstep( 0.3, 0.85, shade ) );
  }`

interface IslandClay {
  map?: THREE.Texture
  /** Leaves, petals and grass: bends in the wind, lit from both sides alike. */
  foliage?: boolean
  /** Dissolve where it would hide Mochi or fill the lens. */
  yields?: boolean
  side?: THREE.Side
}

/** Matte vertex-coloured clay: one light model for the whole island, matching Mochi's. */
export function islandClay({ map, foliage = false, yields = true, side = THREE.FrontSide }: IslandClay = {}) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: !map, map: map ?? null, side: foliage ? THREE.DoubleSide : side })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = air.uTime
    shader.uniforms.uMochi = air.uMochi
    shader.uniforms.uWind = air.uWind
    shader.uniforms.uBiolum = air.uBiolum
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         ${map ? '' : 'attribute float aSway;'}
         uniform float uTime; uniform vec4 uMochi; uniform float uWind; varying vec3 vIsland;`,
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        vec4 islandP = vec4( transformed, 1.0 );
        vec4 root = vec4( 0.0, 0.0, 0.0, 1.0 );
        #ifdef USE_INSTANCING
          islandP = instanceMatrix * islandP;
          root = instanceMatrix * root;
        #else
          root = islandP;
        #endif
        islandP = modelMatrix * islandP;
        root = modelMatrix * root;
        ${
          map
            ? ''
            : `float phase = root.x * 0.32 + root.z * 0.27;
        float gust = uWind * ( 0.65 + 0.35 * sin( uTime * 0.37 + phase * 0.21 ) );
        islandP.xz += aSway * gust * vec2( sin( uTime * 1.25 + phase ), 0.6 * cos( uTime * 1.02 + phase * 1.2 ) );
        vec2 away = root.xz - uMochi.xz;
        float brush = uMochi.w * ( 1.0 - smoothstep( 0.25, 1.25, length( away ) ) ) * step( abs( root.y - uMochi.y ), 1.2 );
        islandP.xz += normalize( away + 0.0001 ) * brush * min( aSway * 5.0, 0.55 );`
        }
        vIsland = islandP.xyz;
        vec4 mvPosition = viewMatrix * islandP;
        gl_Position = projectionMatrix * mvPosition;`,
      )
    const lights = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
      /float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);/,
      'float dotNL = pow( saturate( ( dot( geometryNormal, directLight.direction ) + 0.45 ) / 1.45 ), 1.45 );',
    )
    if (import.meta.env.DEV && !lights.includes('0.45')) console.warn('island clay: light chunk changed, wrap disabled')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         ${AMBIENCE}
         uniform vec4 uMochi; uniform float uBiolum;
         float grain( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        yields
          ? /* glsl */ `
        {
          vec3 ray = uMochi.xyz + vec3( 0.0, 0.6, 0.0 ) - cameraPosition;
          float len = length( ray );
          vec3 q = vIsland - cameraPosition;
          float along = dot( q, ray / len );
          float off = length( q - ray / len * along );
          float hide = ( 1.0 - smoothstep( 0.9, 1.7, off ) ) * step( 0.0, along ) * ( 1.0 - smoothstep( len - 2.2, len - 1.4, along ) );
          hide *= 1.0 - smoothstep( 0.45, 0.8, cameraPosition.y + ray.y / len * along - vIsland.y ); // never the floor
          hide = max( hide * 0.9, 1.02 - 1.02 * smoothstep( 1.0, 1.8, length( q ) ) ) * uMochi.w; // the lens is cleared completely
          if ( grain( gl_FragCoord.xy ) < hide ) discard;
        }`
          : '',
      )
      .replace('#include <lights_lambert_pars_fragment>', lights)
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = clamp( diffuseColor.rgb, 0.0, 1.0 ) * ambience( vIsland ); // edge samples of tiny petals can overshoot')
      .replace(
        '#include <opaque_fragment>',
        // Shadows deepen towards the object's own hue rather than grey, as on Mochi.
        /* glsl */ `
        vec3 lit = clamp( outgoingLight / max( diffuseColor.rgb, vec3( 0.004 ) ), 0.0, 1.06 );
        lit = mix( lit, vec3( 1.0 ), 0.24 ); // keep the shaded side friendly
        outgoingLight = clamp( diffuseColor.rgb * pow( lit, 1.0 + 0.7 * ( 1.0 - min( diffuseColor.rgb, vec3( 1.0 ) ) ) ), 0.0, 1.0 );
        // Sunlit underwater caustics + gentle bioluminescent lift so the sea always feels luminous and alive.
        float subMask = smoothstep( -0.05, -0.55, vIsland.y );
        if ( subMask > 0.001 ) {
          float shallowFade = 1.0 - smoothstep( 4.0, 24.0, -vIsland.y );
          float c1 = sin( vIsland.x * 0.78 + uTime * 1.15 + sin( vIsland.z * 0.62 - uTime * 0.85 ) );
          float c2 = cos( vIsland.z * 0.72 - uTime * 0.95 + cos( vIsland.x * 0.58 + uTime * 0.75 ) );
          float caust = smoothstep( 0.35, 0.96, 0.5 + 0.5 * c1 * c2 );
          vec3 sunlitLift = vec3( 0.14, 0.26, 0.30 ) * ( 0.45 + 0.85 * caust ) * shallowFade;
          vec3 biolumLift = vec3( 0.09, 0.22, 0.32 ) * ( 0.35 + 0.65 * uBiolum );
          outgoingLight = clamp( outgoingLight + ( sunlitLift + biolumLift ) * subMask, 0.0, 1.0 );
        }
        #include <opaque_fragment>`,
      )
    if (foliage)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'),
      )
  }
  mat.customProgramCacheKey = () => `island-${!!map}-${foliage}-${yields}`
  return mat
}

/** Self-lit parts: windows, lamps, stars. Slightly over 1 so the bloom pass gives them a halo. */
export const glowMaterial = (hex: string, power = 1.25) => new THREE.MeshBasicMaterial({ color: srgb(hex).multiplyScalar(power), fog: false })

// ---------------------------------------------------------------------------
// Sea
// ---------------------------------------------------------------------------
const FOG_GLSL = /* glsl */ `
  uniform vec3 uHaze; uniform float uMist;
  vec3 haze( vec3 c, float d ) { return mix( c, uHaze, smoothstep( uMist, uMist + 240.0, d ) ); }`

export function seaMaterial() {
  const N = 512
  const edge = new Float32Array(N)
  for (let i = 0; i < N; i++) edge[i] = shoreline((i / N) * Math.PI * 2 - Math.PI)
  const coast = new THREE.DataTexture(edge, N, 1, THREE.RedFormat, THREE.FloatType)
  coast.wrapS = THREE.RepeatWrapping
  coast.needsUpdate = true
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: air.uTime,
      uCoast: { value: coast },
      uDeep: { value: srgb('#84C9E2') },
      uMid: { value: srgb(PALETTE.water) },
      uShallow: { value: srgb(PALETTE.shallow) },
      uFoam: { value: srgb(PALETTE.foam) },
      uHaze: { value: srgb(PALETTE.haze) },
      uMist: air.uMist,
      uUnderwater: air.uUnderwater,
      uUnderwaterColor: air.uUnderwaterColor,
    },
    vertexShader: /* glsl */ `
      varying vec3 vP;
      void main() { vP = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( vP, 1.0 ); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uCoast; uniform float uTime, uUnderwater; uniform vec3 uDeep, uMid, uShallow, uFoam, uUnderwaterColor;
      varying vec3 vP;
      ${FOG_GLSL}
      float coastAt( float a ) {
        float s = a * ${N}.0 - 0.5; float i = floor( s );
        float p = texelFetch( uCoast, ivec2( int( mod( i, ${N}.0 ) ), 0 ), 0 ).r;
        float q = texelFetch( uCoast, ivec2( int( mod( i + 1.0, ${N}.0 ) ), 0 ), 0 ).r;
        return mix( p, q, s - i );
      }
      void main() {
        float ang = atan( vP.z, vP.x );
        float d = length( vP.xz ) - coastAt( ang / 6.2831853 + 0.5 );
        float w = 0.55 * sin( ang * 17.0 + uTime * 0.21 ) + 0.4 * sin( ang * 31.0 - uTime * 0.3 ) + 0.35 * sin( vP.x * 0.5 + uTime * 0.4 );
        vec3 c = mix( uShallow, uMid, smoothstep( 0.0, 11.0, d + w ) );
        c = mix( c, uDeep, smoothstep( 12.0, 60.0, d + w * 3.0 ) );
        // lapping edge, then two rings travelling ashore
        float foam = 1.0 - smoothstep( 0.35, 0.6, d + 0.35 * sin( uTime * 0.7 + ang * 9.0 ) + w * 0.25 );
        float roll = d + w + uTime * 0.42;
        float band = abs( fract( roll / 3.6 ) - 0.5 ) * 3.6;
        foam = max( foam, ( 1.0 - smoothstep( 0.05, 0.17, band ) ) * smoothstep( 0.4, 1.4, d ) * ( 1.0 - smoothstep( 3.0, 8.5, d + w ) ) * 0.75 );
        // sparse ripple marks further out
        vec2 g = vP.xz * vec2( 0.16, 0.36 ) + vec2( 0.0, uTime * 0.03 );
        vec2 cell = floor( g ); vec2 f = fract( g ) - 0.5;
        float rnd = fract( sin( dot( cell, vec2( 12.98, 78.23 ) ) ) * 43758.5 );
        float dash = ( 1.0 - smoothstep( 0.03, 0.075, abs( f.y + 0.09 * cos( f.x * 6.0 ) + ( rnd - 0.5 ) * 0.4 ) ) ) * ( 1.0 - smoothstep( 0.16, 0.3, abs( f.x ) ) );
        float eye = distance( vP, cameraPosition );
        foam = max( foam, dash * step( 0.72, rnd ) * ( 0.5 + 0.5 * sin( uTime * 0.8 + rnd * 40.0 ) ) * 0.42 * smoothstep( 8.0, 14.0, d ) * ( 1.0 - smoothstep( 70.0, 170.0, eye ) ) );
        c = mix( c, uFoam, foam * 0.9 );
        float alpha = mix( 0.40, 0.78, smoothstep( 0.0, 52.0, d ) );
        alpha = max( alpha, foam * 0.92 );
        if ( !gl_FrontFacing ) {
          float shimmer = 0.5 + 0.5 * sin( vP.x * 0.9 + uTime * 1.4 ) * cos( vP.z * 0.8 - uTime * 1.1 );
          c = mix( uShallow, uFoam, 0.28 + 0.22 * shimmer );
          c = mix( c, uUnderwaterColor, smoothstep( 6.0, 34.0, eye ) * uUnderwater );
          alpha = 0.46;
        } else {
          c = haze( c, eye );
        }
        gl_FragColor = vec4( c, alpha );
        #include <colorspace_fragment>
      }`,
  })
}

/** Pond, stream and waterfall. `uv.y` runs downstream; `aFlow` is 0 on still water, 1 on moving water. */
export function pondMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: air.uTime,
      uMid: { value: srgb('#A4DEEB') },
      uLight: { value: srgb('#CDF3EF') },
      uFoam: { value: srgb(PALETTE.foam) },
      uHaze: { value: srgb(PALETTE.haze) },
      uMist: air.uMist,
      uUnderwater: air.uUnderwater,
      uUnderwaterColor: air.uUnderwaterColor,
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aFlow, aEdge;
      varying vec3 vP; varying vec2 vUv; varying float vFlow, vEdge;
      void main() { vUv = uv; vFlow = aFlow; vEdge = aEdge; vP = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( vP, 1.0 ); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uUnderwater; uniform vec3 uMid, uLight, uFoam, uUnderwaterColor;
      varying vec3 vP; varying vec2 vUv; varying float vFlow, vEdge;
      ${FOG_GLSL}
      float rings( vec2 c, float t ) {
        float r = distance( vP.xz, c ); float age = fract( t );
        return ( 1.0 - smoothstep( 0.03, 0.11, abs( r - age * 2.6 ) ) ) * ( 1.0 - age ) * step( r, 2.7 );
      }
      void main() {
        float w = 0.25 * sin( vP.x * 1.7 + uTime * 0.6 ) + 0.25 * sin( vP.z * 2.1 - uTime * 0.5 );
        vec3 still = mix( uLight, uMid, smoothstep( 0.0, 0.35, vEdge + w * 0.12 ) );
        float foam = max( rings( vec2( 25.2, -11.4 ), uTime * 0.16 ), max( rings( vec2( 31.8, -7.4 ), uTime * 0.13 + 0.4 ), rings( vec2( 30.6, -12.0 ), uTime * 0.15 + 0.7 ) ) ) * 0.7;
        foam = max( foam, 1.0 - smoothstep( 0.02, 0.05, vEdge + w * 0.02 ) );
        float lane = sin( vUv.x * 15.0 + 1.6 * sin( vUv.y * 0.7 ) );
        float streak = smoothstep( 0.35, 0.95, lane * sin( vUv.y * 1.5 - uTime * 3.4 + vUv.x * 7.0 ) );
        foam = mix( foam, max( streak * 0.8, smoothstep( 0.84, 0.98, abs( vUv.x * 2.0 - 1.0 ) ) * 0.8 ), vFlow );
        vec3 c = mix( mix( still, uLight, vFlow * 0.55 ), uFoam, foam );
        float eye = distance( vP, cameraPosition );
        float alpha = mix( 0.56, 0.76, smoothstep( 0.0, 0.4, vEdge ) );
        alpha = max( alpha, max( foam * 0.92, vFlow * 0.72 ) );
        if ( !gl_FrontFacing ) {
          float shimmer = 0.5 + 0.5 * sin( vP.x * 1.4 + uTime * 1.6 ) * cos( vP.z * 1.3 - uTime * 1.2 );
          c = mix( uLight, uFoam, 0.3 + 0.22 * shimmer );
          c = mix( c, uUnderwaterColor, smoothstep( 4.0, 24.0, eye ) * uUnderwater );
          alpha = 0.48;
        } else {
          c = haze( c, eye );
        }
        gl_FragColor = vec4( c, alpha );
        #include <colorspace_fragment>
      }`,
  })
}

// ---------------------------------------------------------------------------
// Sky and air
// ---------------------------------------------------------------------------
/** Clouds and smoke: cream in the sun, a breath of lilac-blue underneath, never grey. */
export const cloudMaterial = (fog = 0.4) =>
  new THREE.ShaderMaterial({
    uniforms: { uSun: { value: srgb('#FFFCF2') }, uShade: { value: srgb('#DDE9F6') }, uHaze: { value: srgb(PALETTE.haze) }, uFog: { value: fog }, uMist: air.uMist },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying float vD;
      void main() {
        vec4 p = vec4( position, 1.0 ); vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3( instanceMatrix ) * n;
        #endif
        vN = normalize( mat3( modelMatrix ) * n );
        vec4 v = viewMatrix * modelMatrix * p; vD = -v.z; gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN; varying float vD; uniform vec3 uSun, uShade, uHaze; uniform float uFog, uMist;
      void main() {
        float l = dot( normalize( vN ), normalize( vec3( -0.5, 0.75, 0.42 ) ) );
        vec3 c = mix( uShade, uSun, smoothstep( -0.65, 0.5, l ) );
        gl_FragColor = vec4( mix( c, uHaze, uFog * smoothstep( uMist, uMist + 210.0, vD ) ), 1.0 );
        #include <colorspace_fragment>
      }`,
  })

export function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: srgb('#93CEF0') },
      uMid: { value: srgb('#BFE6F5') },
      uLow: { value: srgb('#F6F3E6') },
      uHaze: { value: srgb(PALETTE.haze) },
      uUnderwater: air.uUnderwater,
      uUnderwaterColor: air.uUnderwaterColor,
    },
    vertexShader: `varying vec3 vD; void main() { vD = normalize( position ); gl_Position = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position, 1.0 ); gl_Position.z = gl_Position.w * 0.99999; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vD; uniform vec3 uTop, uMid, uLow, uHaze, uUnderwaterColor; uniform float uUnderwater;
      void main() {
        float y = normalize( vD ).y;
        vec3 c = mix( uHaze, uLow, smoothstep( -0.02, 0.03, y ) );
        c = mix( c, uMid, smoothstep( 0.02, 0.15, y ) );
        c = mix( c, uTop, smoothstep( 0.12, 0.6, y ) );
        c = mix( c, uUnderwaterColor, uUnderwater * 0.88 );
        gl_FragColor = vec4( c, 1.0 );
        #include <colorspace_fragment>
      }`,
  })
}

/** Soft round halo, always facing the camera. */
let haloTexture: THREE.CanvasTexture | null = null
export function halo() {
  if (haloTexture) return haloTexture
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,255,255,.85)')
  r.addColorStop(0.35, 'rgba(255,255,255,.32)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  haloTexture = new THREE.CanvasTexture(c)
  return haloTexture
}
