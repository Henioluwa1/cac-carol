'use client'

import { track } from '@vercel/analytics'
import { ArrowLeft, ArrowRight, Hand, Minus, Plus, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

const TOTAL_PAGES = 12
const PAGE_ASPECT_RATIO = 896 / 1200
const PAGE_TRANSITION_MS = 620
const GUIDE_DURATION_MS = 5000
const GUIDE_FADE_MS = 500
const imagePath = (page: number) => `/programme-pages/page-${String(page).padStart(2, '0')}.webp`

type NavigationDirection = 'next' | 'previous'
type NavigationMethod = 'swipe' | 'mouse' | 'keyboard' | 'tap' | 'restart'
type GuidePhase = 'visible' | 'leaving' | 'gone'
type Point = { x: number; y: number }
type PointerInfo = Point & { pointerType: string }
type PinchStart = { distance: number; scale: number }
type ZoomMethod = 'pinch' | 'double_tap' | 'control'

function deviceCategory() {
  if (window.innerWidth < 768) return 'mobile'
  if (window.innerWidth < 1024) return 'tablet'
  return 'desktop'
}

function distanceBetween(first: Point, second: Point) {
  return Math.hypot(second.x - first.x, second.y - first.y)
}

function clampPan(point: Point, scale: number): Point {
  const fittedWidth = Math.min(window.innerWidth, window.innerHeight * PAGE_ASPECT_RATIO)
  const fittedHeight = Math.min(window.innerHeight, window.innerWidth / PAGE_ASPECT_RATIO)
  const limitX = (fittedWidth * (scale - 1)) / 2
  const limitY = (fittedHeight * (scale - 1)) / 2
  return {
    x: Math.min(limitX, Math.max(-limitX, point.x)),
    y: Math.min(limitY, Math.max(-limitY, point.y)),
  }
}

export function ProgrammeViewer() {
  const [page, setPage] = useState(1)
  const [previousPage, setPreviousPage] = useState<number | null>(null)
  const [readyPage, setReadyPage] = useState<number | null>(1)
  const [direction, setDirection] = useState<NavigationDirection>('next')
  const [guidePhase, setGuidePhase] = useState<GuidePhase>('visible')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 })
  const [thankYouVisible, setThankYouVisible] = useState(false)
  const pointerLocations = useRef(new Map<number, PointerInfo>())
  const pointerStart = useRef<(Point & { pointerType: string }) | null>(null)
  const pinchStart = useRef<PinchStart | null>(null)
  const lastTap = useRef<{ time: number; point: Point } | null>(null)
  const gestureActive = useRef(false)
  const suppressClick = useRef(false)
  const transitionTimer = useRef<number | null>(null)
  const guideTimers = useRef<{ leave: number | null; remove: number | null }>({ leave: null, remove: null })
  const dismissGuideRef = useRef<() => void>(() => {})
  const guideStartedAt = useRef(Date.now())
  const guideCompleted = useRef(false)
  const zoomRef = useRef(1)
  const panRef = useRef<Point>({ x: 0, y: 0 })
  const zoomEventSent = useRef(false)
  const completionTracked = useRef(false)
  const openedTracked = useRef(false)
  const pageStartedAt = useRef(Date.now())

  const applyZoom = useCallback((requestedZoom: number, method: ZoomMethod, focus?: Point) => {
    const nextZoom = Math.max(1, Math.min(4, requestedZoom))
    if (Math.abs(nextZoom - zoomRef.current) < 0.01) return

    if (nextZoom > 1 && !zoomEventSent.current) {
      track('page_zoomed', {
        page_number: page,
        zoom_method: method,
        device_category: deviceCategory(),
      })
      zoomEventSent.current = true
    }

    if (nextZoom === 1) {
      panRef.current = { x: 0, y: 0 }
      setPan(panRef.current)
      zoomEventSent.current = false
    } else if (focus) {
      const nextPan = clampPan({
        x: -(focus.x - window.innerWidth / 2) * (nextZoom - 1),
        y: -(focus.y - window.innerHeight / 2) * (nextZoom - 1),
      }, nextZoom)
      panRef.current = nextPan
      setPan(nextPan)
    } else {
      const nextPan = clampPan(panRef.current, nextZoom)
      panRef.current = nextPan
      setPan(nextPan)
    }

    zoomRef.current = nextZoom
    setZoom(nextZoom)
  }, [page])

  const goToPage = useCallback((targetPage: number, method: NavigationMethod) => {
    const nextPage = Math.max(1, Math.min(TOTAL_PAGES, targetPage))
    if (nextPage === page) return
    if (zoomRef.current > 1) applyZoom(1, 'control')

    const secondsOnPreviousPage = Math.round(((Date.now() - pageStartedAt.current) / 1000) * 10) / 10
    track('page_viewed', {
      page_number: nextPage,
      navigation_method: method,
      device_category: deviceCategory(),
      seconds_on_previous_page: secondsOnPreviousPage,
    })
    if (method === 'swipe' || method === 'mouse') {
      track('page_swiped', {
        page_number: nextPage,
        navigation_method: method,
        device_category: deviceCategory(),
      })
    }
    pageStartedAt.current = Date.now()

    lastTap.current = null
    setPreviousPage(readyPage === page ? page : previousPage ?? page)
    setReadyPage(null)
    setDirection(nextPage > page ? 'next' : 'previous')
    setPage(nextPage)
  }, [applyZoom, page, previousPage, readyPage])

  const goNext = useCallback((method: NavigationMethod) => goToPage(page + 1, method), [goToPage, page])
  const goPrevious = useCallback((method: NavigationMethod) => goToPage(page - 1, method), [goToPage, page])

  useEffect(() => {
    if (readyPage !== page || previousPage === null) return
    if (transitionTimer.current) window.clearTimeout(transitionTimer.current)
    transitionTimer.current = window.setTimeout(() => {
      setPreviousPage(null)
      transitionTimer.current = null
    }, PAGE_TRANSITION_MS)
    return () => {
      if (transitionTimer.current) {
        window.clearTimeout(transitionTimer.current)
        transitionTimer.current = null
      }
    }
  }, [page, previousPage, readyPage])

  useEffect(() => {
    const nextPage = page < TOTAL_PAGES ? new Image() : null
    const previousPageImage = page > 1 ? new Image() : null
    if (nextPage) nextPage.src = imagePath(page + 1)
    if (previousPageImage) previousPageImage.src = imagePath(page - 1)
  }, [page])

  useEffect(() => {
    try {
      completionTracked.current = window.sessionStorage.getItem('cac-carol-programme-completed') === 'true'
    } catch {
      completionTracked.current = false
    }

    if (!openedTracked.current) {
      track('programme_opened', { device_category: deviceCategory() })
      track('page_viewed', { page_number: 1, navigation_method: 'open', device_category: deviceCategory() })
      track('welcome_guide_viewed', { page_number: 1, device_category: deviceCategory() })
      openedTracked.current = true
    }

    const dismissGuide = () => {
      if (guideCompleted.current) return
      guideCompleted.current = true
      if (guideTimers.current.leave !== null) window.clearTimeout(guideTimers.current.leave)
      setGuidePhase('leaving')
      track('welcome_guide_completed', {
        duration_seconds: Math.round((Date.now() - guideStartedAt.current) / 100) / 10,
      })
      guideTimers.current.remove = window.setTimeout(() => setGuidePhase('gone'), GUIDE_FADE_MS)
    }

    dismissGuideRef.current = dismissGuide
    guideTimers.current.leave = window.setTimeout(dismissGuide, GUIDE_DURATION_MS)
    return () => {
      if (guideTimers.current.leave !== null) window.clearTimeout(guideTimers.current.leave)
      if (guideTimers.current.remove !== null) window.clearTimeout(guideTimers.current.remove)
      dismissGuideRef.current = () => {}
    }
  }, [])

  useEffect(() => () => {
    if (transitionTimer.current) window.clearTimeout(transitionTimer.current)
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && zoomRef.current > 1) {
        applyZoom(1, 'control')
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        goNext('keyboard')
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        goPrevious('keyboard')
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [applyZoom, goNext, goPrevious])

  function handlePointerDown(event: React.PointerEvent<HTMLElement>) {
    if (event.target instanceof Element && event.target.closest('button')) return
    if (event.pointerType === 'mouse' && event.button !== 0) return

    const point = { x: event.clientX, y: event.clientY }
    pointerLocations.current.set(event.pointerId, { ...point, pointerType: event.pointerType })
    if (pointerLocations.current.size === 1) pointerStart.current = { ...point, pointerType: event.pointerType }
    if (pointerLocations.current.size === 2) {
      const [first, second] = Array.from(pointerLocations.current.values())
      pinchStart.current = { distance: distanceBetween(first, second), scale: zoomRef.current }
      gestureActive.current = true
      pointerStart.current = null
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function handlePointerMove(event: React.PointerEvent<HTMLElement>) {
    if (!pointerLocations.current.has(event.pointerId)) return

    const previous = pointerLocations.current.get(event.pointerId)
    const nextPoint = { x: event.clientX, y: event.clientY }
    pointerLocations.current.set(event.pointerId, { ...nextPoint, pointerType: event.pointerType })

    if (pointerLocations.current.size >= 2) {
      const [first, second] = Array.from(pointerLocations.current.values())
      if (pinchStart.current) {
        const ratio = distanceBetween(first, second) / Math.max(1, pinchStart.current.distance)
        applyZoom(pinchStart.current.scale * ratio, 'pinch')
      }
      return
    }

    if (!previous) return
    const deltaX = nextPoint.x - previous.x
    const deltaY = nextPoint.y - previous.y
    if (zoomRef.current > 1) {
      if (Math.abs(deltaX) > 1 || Math.abs(deltaY) > 1) {
        gestureActive.current = true
        const nextPan = clampPan({ x: panRef.current.x + deltaX, y: panRef.current.y + deltaY }, zoomRef.current)
        panRef.current = nextPan
        setPan(nextPan)
      }
      return
    }

    if (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3) event.preventDefault()
  }

  function handlePointerUp(event: React.PointerEvent<HTMLElement>) {
    const start = pointerStart.current
    const point = { x: event.clientX, y: event.clientY }
    pointerLocations.current.delete(event.pointerId)

    if (gestureActive.current) {
      lastTap.current = null
      if (pointerLocations.current.size === 0) {
        gestureActive.current = false
        pointerStart.current = null
        pinchStart.current = null
      }
      return
    }

    if (!start) {
      pointerStart.current = null
      return
    }

    const deltaX = point.x - start.x
    const deltaY = point.y - start.y
    const threshold = Math.max(42, window.innerWidth * 0.07)

    if (zoomRef.current === 1 && Math.abs(deltaX) > threshold && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
      lastTap.current = null
      suppressClick.current = true
      window.setTimeout(() => { suppressClick.current = false }, 0)
      if (deltaX < 0) goNext(event.pointerType === 'mouse' ? 'mouse' : 'swipe')
      else goPrevious(event.pointerType === 'mouse' ? 'mouse' : 'swipe')
      pointerStart.current = null
      return
    }

    const now = Date.now()
    const isTap = Math.hypot(deltaX, deltaY) < 12
    const previousTap = lastTap.current
    if (isTap && previousTap && now - previousTap.time < 320 && distanceBetween(previousTap.point, point) < 36) {
      lastTap.current = null
      suppressClick.current = true
      window.setTimeout(() => { suppressClick.current = false }, 360)
      if (zoomRef.current > 1) applyZoom(1, 'double_tap')
      else applyZoom(2.2, 'double_tap', point)
    } else {
      lastTap.current = isTap ? { time: now, point } : null
    }
    pointerStart.current = null
    if (pointerLocations.current.size === 0) pinchStart.current = null
  }

  function handlePointerCancel(event: React.PointerEvent<HTMLElement>) {
    pointerLocations.current.delete(event.pointerId)
    pointerStart.current = null
    pinchStart.current = null
    gestureActive.current = false
  }

  function handleZoneClick(directionToGo: NavigationDirection) {
    if (suppressClick.current) {
      suppressClick.current = false
      return
    }
    if (zoomRef.current > 1) return
    if (directionToGo === 'next') goNext('tap')
    else goPrevious('tap')
  }

  function completeProgramme() {
    if (page !== TOTAL_PAGES || completionTracked.current) return
    let alreadyCompleted = false
    try {
      alreadyCompleted = window.sessionStorage.getItem('cac-carol-programme-completed') === 'true'
      if (!alreadyCompleted) window.sessionStorage.setItem('cac-carol-programme-completed', 'true')
    } catch {
      alreadyCompleted = completionTracked.current
    }
    if (alreadyCompleted) return

    completionTracked.current = true
    track('programme_completed', {
      page_number: TOTAL_PAGES,
      device_category: deviceCategory(),
      seconds_on_page: Math.round(((Date.now() - pageStartedAt.current) / 1000) * 10) / 10,
      completed: true,
    })
    track('thank_you_viewed', { page_number: TOTAL_PAGES, device_category: deviceCategory() })
    setThankYouVisible(true)
  }

  function restartProgramme() {
    const secondsOnPreviousPage = Math.round(((Date.now() - pageStartedAt.current) / 1000) * 10) / 10
    track('page_viewed', {
      page_number: 1,
      navigation_method: 'restart',
      device_category: deviceCategory(),
      seconds_on_previous_page: secondsOnPreviousPage,
    })
    setThankYouVisible(false)
    applyZoom(1, 'control')
    setPreviousPage(page)
    setReadyPage(null)
    setDirection('previous')
    setPage(1)
    pageStartedAt.current = Date.now()
  }

  return (
    <main
      className="programme-stage"
      aria-label="CAC Christmas Carol programme"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      <div className="programme-backdrop" aria-hidden="true">
        {previousPage !== null && (
          <img
            key={`background-leaving-${previousPage}`}
            className="programme-backdrop__image programme-backdrop__image--leaving"
            src={imagePath(previousPage)}
            alt=""
          />
        )}
        <img
          key={`background-current-${page}`}
          className={`programme-backdrop__image ${previousPage === null ? 'programme-backdrop__image--initial' : 'programme-backdrop__image--entering'}`}
          src={imagePath(page)}
          alt=""
        />
        <div className="programme-backdrop__tint" />
      </div>

      <button
        className={`navigation-zone navigation-zone--left ${zoom > 1 ? 'navigation-zone--zoomed' : ''}`}
        aria-label="Previous page"
        onClick={() => handleZoneClick('previous')}
        disabled={page === 1 || zoom > 1}
      />
      <figure className="page-frame" aria-live="polite" aria-atomic="true">
        <div
          className="page-zoom-layer"
          style={{ transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})` }}
        >
          {previousPage !== null && (
            <img
              key={`leaving-${previousPage}`}
              className={`programme-page programme-page--${readyPage === page ? 'leaving' : 'holding'} programme-page--${direction}`}
              src={imagePath(previousPage)}
              alt=""
              aria-hidden="true"
              draggable={false}
            />
          )}
          <img
            key={page}
            className={`programme-page ${readyPage === page ? `programme-page--entering programme-page--${direction}` : 'programme-page--loading'}`}
            src={imagePath(page)}
            alt={`CAC Christmas Carol Programme, page ${page} of ${TOTAL_PAGES}`}
            fetchPriority={page === 1 ? 'high' : 'auto'}
            onLoad={() => setReadyPage(page)}
            draggable={false}
          />
        </div>
      </figure>
      <button
        className={`navigation-zone navigation-zone--right ${zoom > 1 ? 'navigation-zone--zoomed' : ''}`}
        aria-label="Next page"
        onClick={() => handleZoneClick('next')}
        disabled={page === TOTAL_PAGES || zoom > 1}
      />

      <div className="zoom-toolbar" role="group" aria-label="Image zoom controls">
        <button type="button" aria-label="Zoom out" onClick={() => applyZoom(zoom - 0.5, 'control')} disabled={zoom <= 1}>
          <Minus aria-hidden="true" />
        </button>
        <button type="button" aria-label="Reset zoom" onClick={() => applyZoom(1, 'control')} disabled={zoom === 1}>
          <RotateCcw aria-hidden="true" />
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => applyZoom(zoom + 0.5, 'control')} disabled={zoom >= 4}>
          <Plus aria-hidden="true" />
        </button>
      </div>

      <div className="page-indicator" aria-label={`Page ${page} of ${TOTAL_PAGES}`} aria-live="polite">
        <span key={page} className="page-indicator__current" aria-hidden="true">{page}</span>
        <span className="page-indicator__divider" aria-hidden="true" />
        <span className="page-indicator__total" aria-hidden="true">{TOTAL_PAGES}</span>
      </div>

      {page === TOTAL_PAGES && !thankYouVisible && !completionTracked.current && (
        <button type="button" className="completion-control" onClick={completeProgramme}>
          Finish the programme <ArrowRight aria-hidden="true" />
        </button>
      )}

      {guidePhase !== 'gone' && (
        <div
          className={`navigation-guide navigation-guide--${guidePhase}`}
          role="status"
          aria-live="polite"
          onClick={() => dismissGuideRef.current()}
        >
          <div className="navigation-guide__panel">
            <p className="navigation-guide__eyebrow">WELCOME!</p>
            <h1 className="navigation-guide__title">5 LESSONS OF CHRISTMAS &amp; CAROL</h1>
            <p className="navigation-guide__theme">KING OF KINGS</p>
            <div className="navigation-guide__gesture" aria-hidden="true">
              <ArrowLeft className="navigation-guide__arrow" />
              <Hand className="navigation-guide__hand" />
              <ArrowRight className="navigation-guide__arrow" />
            </div>
            <p className="navigation-guide__instruction">Swipe left or right to explore the programme.</p>
            <button
              type="button"
              className="navigation-guide__dismiss"
              onClick={(event) => {
                event.stopPropagation()
                dismissGuideRef.current()
              }}
            >
              Start exploring
            </button>
          </div>
        </div>
      )}

      {thankYouVisible && (
        <section className="thank-you" role="dialog" aria-modal="true" aria-labelledby="thank-you-title">
          <div className="thank-you__panel">
            <p className="thank-you__eyebrow">CAC · CHRISTMAS CAROL</p>
            <h2 id="thank-you-title">THANK YOU!</h2>
            <p className="thank-you__message">Thank you for joining us.</p>
            <p className="thank-you__blessing">May the joy, peace and love of Christ remain with you.</p>
            <p className="thank-you__merry">MERRY CHRISTMAS!</p>
            <p className="thank-you__signature">5 Lessons of Christmas &amp; Carol<br />King of Kings</p>
            <button type="button" className="thank-you__restart" onClick={restartProgramme}>
              <ArrowLeft aria-hidden="true" /> Revisit the programme
            </button>
          </div>
        </section>
      )}
    </main>
  )
}
