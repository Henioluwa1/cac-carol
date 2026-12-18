'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const TOTAL_PAGES = 12
const imagePath = (page: number) => `/programme-pages/page-${String(page).padStart(2, '0')}.webp`

export function ProgrammeViewer() {
  const [page, setPage] = useState(1)
  const pointerStart = useRef<{ x: number; y: number } | null>(null)

  const goToPage = useCallback((nextPage: number) => {
    setPage(Math.max(1, Math.min(TOTAL_PAGES, nextPage)))
  }, [])

  const goNext = useCallback(() => goToPage(page + 1), [goToPage, page])
  const goPrevious = useCallback(() => goToPage(page - 1), [goToPage, page])

  useEffect(() => {
    const nextPage = page < TOTAL_PAGES ? new Image() : null
    const previousPage = page > 1 ? new Image() : null
    if (nextPage) nextPage.src = imagePath(page + 1)
    if (previousPage) previousPage.src = imagePath(page - 1)
  }, [page])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        setPage((current) => Math.min(TOTAL_PAGES, current + 1))
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        setPage((current) => Math.max(1, current - 1))
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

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
      if (deltaX < 0) goNext()
      else goPrevious()
    }
    pointerStart.current = null
  }

  function handlePointerCancel() {
    pointerStart.current = null
  }

  function handleZoneClick(direction: 'previous' | 'next') {
    if (direction === 'next') goNext()
    else goPrevious()
  }

  return (
    <main
      className="programme-stage"
      aria-label="CAC Christmas Carol programme"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      <button
        className="navigation-zone navigation-zone--left"
        aria-label="Previous page"
        onClick={() => handleZoneClick('previous')}
        disabled={page === 1}
      />
      <figure className="page-frame" aria-live="polite" aria-atomic="true">
        <img
          key={page}
          className="programme-page"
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
    </main>
  )
}
