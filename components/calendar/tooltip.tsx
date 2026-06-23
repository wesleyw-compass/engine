'use client'

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import s from './calendar.module.css'

type TooltipApi = {
  show: (content: ReactNode, anchor: DOMRect) => void
  hide: () => void
}

const TooltipCtx = createContext<TooltipApi | null>(null)

/**
 * Hook used by calendar items to pop a rich details card on hover/focus.
 * Returns null when rendered outside a <TooltipProvider> (renders nothing).
 */
export function useTooltip() {
  return useContext(TooltipCtx)
}

/**
 * Provides a single floating details card shared by every calendar item.
 * The card is portalled to <body> so it is never clipped by the scrollable
 * grid, and it is repositioned to stay within the viewport.
 */
export function TooltipProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<ReactNode>(null)
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)

  const show = useCallback((node: ReactNode, rect: DOMRect) => {
    setContent(node)
    setAnchor(rect)
    setPos(null)
  }, [])

  const hide = useCallback(() => {
    setContent(null)
    setAnchor(null)
    setPos(null)
  }, [])

  // Measure the card once rendered, then clamp it inside the viewport.
  useLayoutEffect(() => {
    if (!anchor || !cardRef.current) return
    const card = cardRef.current.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    let left = anchor.left
    let top = anchor.bottom + 8
    if (left + card.width + 8 > vw) left = vw - card.width - 8
    if (left < 8) left = 8
    // Flip above the anchor if it would overflow the bottom edge.
    if (top + card.height + 8 > vh) top = anchor.top - card.height - 8
    if (top < 8) top = 8
    setPos({ top, left })
  }, [anchor, content])

  return (
    <TooltipCtx.Provider value={{ show, hide }}>
      {children}
      {content !== null &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={cardRef}
            className={s.hoverCard}
            role="tooltip"
            style={{
              top: pos?.top ?? -9999,
              left: pos?.left ?? -9999,
              visibility: pos ? 'visible' : 'hidden',
            }}
          >
            {content}
          </div>,
          document.body
        )}
    </TooltipCtx.Provider>
  )
}
