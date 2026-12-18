import { useEffect, useRef, useState } from 'react'
import { BUDDY_IMAGE } from '../content/brand'
import { cutout } from '../lib/cutout'

/** Clara, still, cut out of her background so the hero video shows around her. Stays square. */
export default function ClaraCutout({ className = '' }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [src, setSrc] = useState<string>()

  useEffect(() => {
    let live = true
    const img = new Image()
    img.onload = () => {
      if (!live) return
      const size = Math.min(1024, Math.round((box.current?.clientWidth || 540) * Math.min(devicePixelRatio || 1, 2)))
      setSrc(cutout(img, size).toDataURL('image/png'))
    }
    img.src = BUDDY_IMAGE
    return () => { live = false }
  }, [])

  return (
    <div ref={box} className={`aspect-square ${className}`}>
      {src && (
        <img
          src={src}
          alt="Clara, your health assistant"
          draggable={false}
          className="h-full w-full select-none"
        />
      )}
    </div>
  )
}
