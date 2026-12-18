'use client'

import { track } from '@vercel/analytics'
import { useEffect, useRef, useState } from 'react'

const TOTAL_PAGES = 13
const imagePath = (page: number) => `/programme-pages/page-${String(page).padStart(2, '0')}.webp`
const navigationItems = [
  { label: 'ALL SAINTS DCC HQ', page: 1 },
  { label: 'ORDER OF PROGRAMME', page: 2 },
  { label: 'JOY FILLS OUR INMOST HEART', page: 3 },
  { label: 'MEDLEY 1', page: 4 },
  { label: 'JESUS OUR CHRISTMAS HOPE', page: 6 },
  { label: 'MEDLEY 2', page: 7 },
  { label: 'THE KING HAS COME', page: 8 },
  { label: 'HEAVEN SENT A SAVIOUR', page: 9 },
  { label: 'IT CAME UPON THE MIDNIGHT CLEAR', page: 10 },
  { label: 'CELEBRATE HIM', page: 11 },
  { label: 'KERESIMESI ABIAGO', page: 12 },
]

function deviceCategory() {
  if (window.innerWidth < 768) return 'mobile'
  if (window.innerWidth < 1024) return 'tablet'
  return 'desktop'
}

export function ProgrammeViewer() {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLElement | null>(null)
  const viewedPages = useRef(new Set<number>())
  const openedTracked = useRef(false)
  const completionTracked = useRef(false)

  useEffect(() => {
    if (openedTracked.current) return

    track('programme_opened', { device_category: deviceCategory() })
    openedTracked.current = true

    const pageElements = Array.from(document.querySelectorAll<HTMLElement>('[data-programme-page]'))

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.35) continue
          const pageNumber = Number((entry.target as HTMLElement).dataset.programmePage)
          if (!pageNumber || viewedPages.current.has(pageNumber)) continue

          viewedPages.current.add(pageNumber)
          track('page_viewed', {
            page_number: pageNumber,
            navigation_method: 'scroll',
            device_category: deviceCategory(),
          })

          if (pageNumber === TOTAL_PAGES && !completionTracked.current) {
            completionTracked.current = true
            track('programme_completed', {
              page_number: TOTAL_PAGES,
              device_category: deviceCategory(),
              completed: true,
            })
          }
        }
      },
      { threshold: [0.35, 0.7] },
    )

    pageElements.forEach((element) => observer.observe(element))

    let progressFrame: number | null = null
    const reportScrollProgress = () => {
      if (progressFrame !== null) return
      progressFrame = window.requestAnimationFrame(() => {
        progressFrame = null
        const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight
        const progress = scrollableHeight > 0 ? Math.round((window.scrollY / scrollableHeight) * 100) : 100
        track('programme_scroll_progress', { progress_percent: Math.min(100, Math.max(0, progress)) })
      })
    }

    window.addEventListener('scroll', reportScrollProgress, { passive: true })

    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', reportScrollProgress)
      if (progressFrame !== null) window.cancelAnimationFrame(progressFrame)
    }
  }, [])

  useEffect(() => {
    if (!menuOpen) return

    function closeOnOutsidePointer(event: PointerEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false)
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer)
    return () => document.removeEventListener('pointerdown', closeOnOutsidePointer)
  }, [menuOpen])

  useEffect(() => {
    function closeMenu(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false)
    }

    window.addEventListener('keydown', closeMenu)
    return () => window.removeEventListener('keydown', closeMenu)
  }, [])

  return (
    <main className="programme-page-shell" aria-label="CAC Christmas Carol programme">
      <div className="programme-backdrop" aria-hidden="true" />
      <header ref={menuRef} className={`site-nav ${menuOpen ? 'site-nav--open' : ''}`}>
        <button
          type="button"
          className="site-nav__toggle"
          aria-label={menuOpen ? 'Close programme menu' : 'Open programme menu'}
          aria-expanded={menuOpen}
          aria-controls="programme-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span />
          <span />
          <span />
        </button>
        <nav className="site-nav__links" id="programme-menu" aria-label="Programme titles">
          {navigationItems.map(({ label, page }) => (
            <a key={`${page}-${label}`} href={`#programme-page-${page}`} onClick={() => setMenuOpen(false)}>
              {label}
            </a>
          ))}
        </nav>
      </header>

      <div className="programme-pages" id="programme">
        {Array.from({ length: TOTAL_PAGES }, (_, index) => {
          const page = index + 1
          return (
            <section
              key={page}
              className="programme-page-section"
              id={`programme-page-${page}`}
              data-programme-page={page}
              aria-label={`Programme page ${page} of ${TOTAL_PAGES}`}
            >
              <img
                className="programme-page-image"
                src={imagePath(page)}
                alt={`CAC Christmas Carol Programme, page ${page} of ${TOTAL_PAGES}`}
                fetchPriority={page === 1 ? 'high' : 'auto'}
                loading={page === 1 ? 'eager' : 'lazy'}
                draggable={false}
              />
            </section>
          )
        })}
      </div>
    </main>
  )
}
