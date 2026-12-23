import { useEffect } from 'react'
import { HamsterScene } from './components/HamsterScene'
import { UIOverlay } from './components/UIOverlay'

export default function SheetPage() {
  useEffect(() => {
    document.title = 'Mochi · 3D character sheet'
  }, [])
  return (
    <>
      <HamsterScene />
      <UIOverlay />
    </>
  )
}
