'use client'

import { ArrowLeft, ArrowRight, Hand } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'

const TOTAL_PAGES = 12
const PAGE_TRANSITION_MS = 460
const imagePath = (page: number) => `/programme-pages/page-${String(page).padStart(2, '0')}.webp`

type NavigationDirection = 'next' | 'previous'
type GuidePhase = 'visible' | 'leaving' | 'gone'

export function ProgrammeViewer() {
  const [page, setPage] = useState(1)
  const [previousPage, setPreviousPage] = useState<number | null>(null)
  const [direction, setDirection] = useState<NavigationDirection>('next')
  const [guidePhase, setGuidePhase] = useState<GuidePhase>('visible')
  const pointerStart = useRef<{ x: number; y: number } | null>(null)
  const suppressClick = useRef(false)
  const transitionTimer = useRef<number | null>(null)

  const goToPage = useCallback((targetPage: number) => {
    const nextPage = Math.max(1, Math.min(TOTAL_PAGES, targetPage))
    if (nextPage === page) return

    setPreviousPage(page)
    setDirection(nextPage > page ? 'next' : 'previous')
    setPage(nextPage)
    if (transitionTimer.current) window.clearTimeout(transitionTimer.current)
    transitionTimer.current = window.setTimeout(() => {
      setPreviousPage(null)
      transitionTimer.current = null
    }, PAGE_TRANSITION_MS)
  }, [page])

  const goNext = useCallback(() => goToPage(page + 1), [goToPage, page])
  const goPrevious = useCallback(() => goToPage(page - 1), [goToPage, page])

  useEffect(() => {
    const nextPage = page < TOTAL_PAGES ? new Image() : null
    const previousPageImage = page > 1 ? new Image() : null
    if (nextPage) nextPage.src = imagePath(page + 1)
    if (previousPageImage) previousPageImage.src = imagePath(page - 1)
  }, [page])

  useEffect(() => {
    const leaveTimer = window.setTimeout(() => setGuidePhase('leaving'), 5000)
    const removeTimer = window.setTimeout(() => setGuidePhase('gone'), 5600)
    return () => {
      window.clearTimeout(leaveTimer)
      window.clearTimeout(removeTimer)
    }
  }, [])

  useEffect(() => () => {
    if (transitionTimer.current) window.clearTimeout(transitionTimer.current)
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        goNext()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        goPrevious()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [goNext, goPrevious])

  function handlePointerDown(event: React.PointerEvent<HTMLElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    pointerStart.current = { x: event.clientX, y: event.clientY }
  }

  function handlePointerUp(event: React.PointerEvent<HTMLElement>) {
    if (!pointerStart.current) return
    const deltaX = event.clientX - pointerStart.current.x
    const deltaY = event.clientY - pointerStart.current.y
    const threshold = Math.max(42, window.innerWidth * 0.07)

    if (Math.abs(deltaX) > threshold && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
      suppressClick.current = true
      window.setTimeout(() => { suppressClick.current = false }, 0)
      if (deltaX < 0) goNext()
      else goPrevious()
    }
    pointerStart.current = null
  }

  function handlePointerCancel() {
    pointerStart.current = null
  }

  function handleZoneClick(directionToGo: NavigationDirection) {
    if (suppressClick.current) {
      suppressClick.current = false
      return
    }
    if (directionToGo === 'next') goNext()
    else goPrevious()
  }

  return (
    <main
      className="programme-stage"
      style={{ '--programme-artwork': `url("${imagePath(page)}")` } as CSSProperties}
      aria-label="CAC Christmas Carol programme"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      <div className="programme-backdrop" aria-hidden="true" />
      <button
        className="navigation-zone navigation-zone--left"
        aria-label="Previous page"
        onClick={() => handleZoneClick('previous')}
        disabled={page === 1}
      />
      <figure className="page-frame" aria-live="polite" aria-atomic="true">
        {previousPage !== null && (
          <img
            key={`leaving-${previousPage}`}
            className={`programme-page programme-page--leaving programme-page--${direction}`}
            src={imagePath(previousPage)}
            alt=""
            aria-hidden="true"
            draggable={false}
          />
        )}
        <img
          key={page}
          className={`programme-page programme-page--entering programme-page--${direction}`}
          src={imagePath(page)}
          alt={`CAC Christmas Carol Programme, page ${page} of ${TOTAL_PAGES}`}
          fetchPriority={page === 1 ? 'high' : 'auto'}
          draggable={false}
        />
      </figure>
      <button
        className="navigation-zone navigation-zone--right"
        aria-label="Next page"
        onClick={() => handleZoneClick('next')}
        disabled={page === TOTAL_PAGES}
      />
      <div className="page-indicator" aria-label={`Page ${page} of ${TOTAL_PAGES}`}>
        <span aria-hidden="true">{page}</span>
        <span className="page-indicator__divider" aria-hidden="true" />
        <span className="page-indicator__total" aria-hidden="true">{TOTAL_PAGES}</span>
      </div>
      {guidePhase !== 'gone' && (
        <div className={`navigation-guide navigation-guide--${guidePhase}`} role="status" aria-live="polite">
          <div className="navigation-guide__panel">
            <p className="navigation-guide__eyebrow">CAC · CHRISTMAS CAROL</p>
            <p className="navigation-guide__title">Swipe to explore the programme</p>
            <div className="navigation-guide__gesture">
              <span className="navigation-guide__direction"><ArrowLeft aria-hidden="true" />Swipe left</span>
              <Hand className="navigation-guide__hand" aria-hidden="true" />
              <span className="navigation-guide__direction">Swipe right<ArrowRight aria-hidden="true" /></span>
            </div>
            <div className="navigation-guide__keys">
              <span><ArrowLeft aria-hidden="true" />Next page</span>
              <span>Previous page<ArrowRight aria-hidden="true" /></span>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
