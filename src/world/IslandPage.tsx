import { useEffect, useState } from 'react'
import IslandScene from './IslandScene'
import { IslandUI } from './IslandUI'
import { getWorld } from './world'

/** Signs are painted with Fredoka, so the font has to arrive before the island is grown. */
const fonts = () => Promise.race([document.fonts.load('600 48px Fredoka'), new Promise((r) => setTimeout(r, 2500))])

export default function IslandPage() {
  const [grown, setGrown] = useState(false)
  useEffect(() => {
    let live = true
    document.title = "Mochi's Little World"
    void fonts().then(() => {
      // Two frames, so the loading card is on screen before the heavy second.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!live) return
          getWorld()
          setGrown(true)
        }),
      )
    })
    return () => {
      live = false
    }
  }, [])
  return (
    <>
      <div className="fixed inset-0 bg-[#c6e9f4]" />
      {grown && <IslandScene />}
      <IslandUI grown={grown} />
    </>
  )
}
