import { Bloom, EffectComposer } from '@react-three/postprocessing'

/**
 * Desktop/high-quality bloom, kept in its own lazy chunk so phones (which
 * never render it) do not download the post-processing stack at all.
 */
export default function BloomEffect() {
  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur luminanceThreshold={1.03} luminanceSmoothing={0.1} intensity={0.5} radius={0.6} />
    </EffectComposer>
  )
}
