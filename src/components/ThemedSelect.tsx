'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { filterSelectOptions, moveSelectIndex, typeaheadSelectIndex, type SelectOption } from '@/lib/select-options'
import './themed-select.css'

type Props = { label: string; value: string; options: readonly SelectOption[]; onChange: (value: string) => void; searchable?: boolean }

export default function ThemedSelect({ label, value, options, onChange, searchable = false }: Props) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const filterInput = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const typeahead = useRef({ text: '', time: 0 })
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('')
  const [active, setActive] = useState(0)
  const filtered = useMemo(() => filterSelectOptions(options, filter), [options, filter])
  const selected = options.find(option => option.value === value)
  const groups = [...new Set(filtered.map(option => option.group || ''))]
  const activeId = open && filtered[active] ? `${id}-option-${active}` : undefined

  const position = useCallback(() => {
    if (!trigger.current || !panel.current) return
    const anchor = trigger.current.getBoundingClientRect()
    const viewportHeight = window.visualViewport?.height || window.innerHeight
    const viewportWidth = window.visualViewport?.width || window.innerWidth
    const width = Math.min(Math.max(anchor.width, 260), viewportWidth - 24)
    const below = viewportHeight - anchor.bottom - 20
    const above = anchor.top - 20
    const down = below >= 280 || below >= above
    const compactViewport = Math.max(above, below) < 240
    const maxHeight = compactViewport ? Math.max(100, viewportHeight - 24) : Math.max(100, Math.min(420, down ? below : above))
    Object.assign(panel.current.style, { width: `${width}px`, maxHeight: `${maxHeight}px`, left: `${Math.max(12, Math.min(anchor.left, viewportWidth - width - 12))}px` })
    const height = panel.current.getBoundingClientRect().height
    panel.current.style.top = `${compactViewport ? 12 : Math.max(12, Math.min(down ? anchor.bottom + 8 : anchor.top - height - 8, viewportHeight - height - 12))}px`
  }, [])

  const close = useCallback((restore = true) => {
    if (panel.current && typeof panel.current.hidePopover === 'function' && panel.current.matches(':popover-open')) panel.current.hidePopover()
    if (panel.current) panel.current.dataset.open = 'false'
    setOpen(false)
    if (restore) trigger.current?.focus({ preventScroll: true })
  }, [])

  function show() {
    if (!panel.current) return
    setFilter('')
    setActive(Math.max(0, options.findIndex(option => option.value === value)))
    setOpen(true)
    if (typeof panel.current.showPopover === 'function') panel.current.showPopover()
    else { panel.current.dataset.fallback = 'true'; panel.current.dataset.open = 'true' }
    position()
    requestAnimationFrame(() => {
      position()
      ;(searchable ? filterInput.current : list.current)?.focus({ preventScroll: true })
    })
  }

  function choose(option: SelectOption) {
    onChange(option.value)
    close()
  }

  function handleKeys(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); return }
    if (event.key === 'Tab' && open) {
      const owner = trigger.current?.closest('dialog')
      const controls = owner ? Array.from(owner.querySelectorAll<HTMLElement>('a[href],button,input,select,summary,[tabindex="0"]')).filter(element => element.tabIndex >= 0 && element.getClientRects().length && !panel.current?.contains(element) && !element.matches(':disabled')) : []
      const index = controls.indexOf(trigger.current!)
      if (index >= 0 && controls.length) {
        event.preventDefault(); event.stopPropagation()
        const next = controls[(index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length]
        close(false); next.focus({ preventScroll: true })
      } else close(false)
      return
    }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) && !(searchable && event.target === filterInput.current && ['Home', 'End'].includes(event.key))) {
      event.preventDefault(); event.stopPropagation()
      if (!open) show()
      else setActive(index => moveSelectIndex(filtered.length, index, event.key))
      return
    }
    if (event.key === 'Enter' || (event.key === ' ' && event.target !== filterInput.current)) {
      event.preventDefault(); event.stopPropagation()
      if (!open) show()
      else if (filtered[active]) choose(filtered[active])
      return
    }
    if (!searchable && open && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      const now = Date.now()
      typeahead.current = { text: now - typeahead.current.time < 600 ? typeahead.current.text + event.key : event.key, time: now }
      const text = /^(.)\1+$/.test(typeahead.current.text) ? event.key : typeahead.current.text
      setActive(index => typeaheadSelectIndex(filtered, text, index))
    }
  }

  useEffect(() => {
    if (!open) return
    const option = document.getElementById(`${id}-option-${active}`)
    if (!option || !list.current) return
    const itemBox = option.getBoundingClientRect(), listBox = list.current.getBoundingClientRect()
    if (itemBox.top < listBox.top + 28) list.current.scrollTop -= listBox.top + 28 - itemBox.top
    else if (itemBox.bottom > listBox.bottom) list.current.scrollTop += itemBox.bottom - listBox.bottom
  }, [active, open, id, filter])

  useEffect(() => {
    if (!open) return
    const resize = () => position()
    const outside = (event: PointerEvent) => {
      if (!panel.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) close(false)
    }
    const owner = trigger.current?.closest('dialog')
    const ownerClosed = () => close(false)
    const scrolled = (event: Event) => {
      if (owner?.contains(event.target as Node) && !panel.current?.contains(event.target as Node)) close(false)
    }
    window.addEventListener('resize', resize)
    window.visualViewport?.addEventListener('resize', resize)
    document.addEventListener('pointerdown', outside)
    window.addEventListener('scroll', scrolled, true)
    owner?.addEventListener('close', ownerClosed)
    return () => {
      window.removeEventListener('resize', resize)
      window.visualViewport?.removeEventListener('resize', resize)
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('scroll', scrolled, true)
      owner?.removeEventListener('close', ownerClosed)
    }
  }, [open, close, position])

  return <div className="hub-select">
    <label id={`${id}-label`} htmlFor={`${id}-trigger`} className="hub-select-label">{label}</label>
    <button ref={trigger} id={`${id}-trigger`} type="button" role="combobox" aria-labelledby={`${id}-label`}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={`${id}-panel`} data-value={value}
      className="hub-select-trigger" onClick={() => open ? close() : show()} onKeyDown={handleKeys}>
      <span className="hub-select-value">{selected?.label || 'Choose an option'}</span>
      <span className="hub-select-chevron" aria-hidden="true"><ChevronDown size={17}/></span>
    </button>
    <div ref={panel} id={`${id}-panel`} popover="auto" role="dialog" aria-label={`Choose ${label}`}
      data-hub-select-popup="" data-open={open} className="hub-select-popover" onKeyDown={handleKeys}
      onToggle={event => setOpen((event.nativeEvent as ToggleEvent).newState === 'open')}>
      <div className="hub-select-heading"><span>{label}</span><span>{filtered.length} options</span></div>
      {searchable && <div className="hub-select-filter"><Search size={16} aria-hidden="true"/>
        <input ref={filterInput} type="text" aria-label={`Filter ${label}`} placeholder="Find a category…" autoComplete="off" maxLength={100}
          role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-activedescendant={activeId} aria-autocomplete="list"
          value={filter} onChange={event => { setFilter(event.target.value); setActive(0) }}/>
      </div>}
      <div ref={list} id={`${id}-list`} role="listbox" aria-label={`${label} options`} tabIndex={searchable ? -1 : 0}
        aria-activedescendant={searchable ? undefined : activeId} className="hub-select-options hub-scrollbar">
        {groups.map(group => <div key={group} role="group" aria-label={group || 'General'}>
          {group && <div className="hub-select-group" aria-hidden="true">{group}</div>}
          {filtered.filter(option => (option.group || '') === group).map(option => {
            const index = filtered.indexOf(option)
            return <button key={option.value} type="button" role="option" tabIndex={-1} id={`${id}-option-${index}`}
              aria-selected={option.value === value} data-value={option.value} data-active={index === active}
              className="hub-select-option" onPointerMove={event => { if (event.pointerType === 'mouse') setActive(index) }}
              onPointerDown={event => { if (event.pointerType === 'mouse') event.preventDefault() }} onClick={() => choose(option)}>
              <span><span className="hub-select-option-label">{option.label}</span>{option.description && <span className="hub-select-option-description">{option.description}</span>}</span>
              <span className="hub-select-check" aria-hidden="true">{option.value === value && <Check size={14} strokeWidth={2.5}/>}</span>
            </button>
          })}
        </div>)}
      </div>
      {!filtered.length && <p className="hub-select-empty" role="status">No options match. Try another word.</p>}
      <div className="hub-select-footer" aria-hidden="true">↑ ↓ to explore <span>Enter to choose · Esc to close</span></div>
    </div>
  </div>
}
