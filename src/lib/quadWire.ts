import * as THREE from 'three'

/**
 * glTF stores triangles, but Blender emits each quad as two consecutive ones and
 * Draco was told to keep that order. Dropping every shared diagonal gives back the
 * authored quad cage. Morph attributes are shared, so the wire follows expressions.
 */
export function quadWireframe(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const idx = source.index!.array
  const lines: number[] = []
  const edges = (o: number): [number, number][] => [
    [idx[o], idx[o + 1]],
    [idx[o + 1], idx[o + 2]],
    [idx[o + 2], idx[o]],
  ]
  for (let i = 0; i < idx.length; i += 6) {
    const a = edges(i)
    const b = i + 3 < idx.length ? edges(i + 3) : []
    const same = (p: [number, number], q: [number, number]) =>
      (p[0] === q[0] && p[1] === q[1]) || (p[0] === q[1] && p[1] === q[0])
    for (const e of a) if (!b.some((f) => same(e, f))) lines.push(...e)
    for (const e of b) if (!a.some((f) => same(e, f))) lines.push(...e)
  }
  const wire = new THREE.BufferGeometry()
  wire.setAttribute('position', source.attributes.position)
  wire.morphAttributes.position = source.morphAttributes.position
  wire.morphTargetsRelative = source.morphTargetsRelative
  wire.setIndex(lines)
  return wire
}
