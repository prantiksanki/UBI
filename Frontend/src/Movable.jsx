import { useRef, useState } from 'react'
import { GripHorizontal } from 'lucide-react'

const KEY = 'pd.layout'

function load(ids) {
  let saved = []
  try {
    saved = JSON.parse(localStorage.getItem(KEY)) ?? []
  } catch {
    saved = []
  }
  // Keep the saved order, drop cards that no longer exist and append new ones.
  return [...saved.filter((id) => ids.includes(id)), ...ids.filter((id) => !saved.includes(id))]
}

// A grid whose cards can be rearranged by dragging the grip, or with the arrow keys on it.
export default function MovableGrid({ cards }) {
  const ids = cards.map((c) => c.id)
  const [order, setOrder] = useState(() => load(ids))
  const [armed, setArmed] = useState(null)
  const dragging = useRef(null)

  function move(id, to) {
    setOrder((current) => {
      const from = current.indexOf(id)
      if (from < 0 || to < 0 || to >= current.length || from === to) return current
      const next = [...current]
      next.splice(to, 0, ...next.splice(from, 1))
      localStorage.setItem(KEY, JSON.stringify(next))
      return next
    })
  }

  const release = () => { dragging.current = null; setArmed(null) }

  return (
    <div className="bento">
      {order.map((id) => {
        const card = cards.find((c) => c.id === id)
        if (!card) return null
        return (
          <div
            key={id}
            id={`card-${id}`}
            className={`tile span-${card.span} ${armed === id ? 'lifted' : ''}`}
            draggable={armed === id}
            onDragStart={(e) => {
              dragging.current = id
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('text/plain', id)
            }}
            onDragOver={(e) => {
              // Files dragged from the desktop belong to the upload box, not to the layout.
              if (!dragging.current) return
              e.preventDefault()
              if (dragging.current !== id) move(dragging.current, order.indexOf(id))
            }}
            onDrop={(e) => dragging.current && e.preventDefault()}
            onDragEnd={release}
          >
            <button
              className="grip"
              aria-label={`Move ${card.label}. Drag, or use the arrow keys.`}
              title="Drag to move"
              onPointerDown={() => setArmed(id)}
              onPointerUp={release}
              onKeyDown={(e) => {
                const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]
                if (!step) return
                e.preventDefault()
                move(id, order.indexOf(id) + step)
              }}
            >
              <GripHorizontal size={16} />
            </button>
            {card.node}
          </div>
        )
      })}
    </div>
  )
}
