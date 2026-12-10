'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { ArrowRight, Loader2, Search, SlidersHorizontal, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { availableSearchCategories, defaultSearchFilters, findSearchPages, searchRecords, suggestSearchCategories, visibleSearchSources, type SearchContext, type SearchFilters, type SearchGroup } from '@/lib/application-search'

export default function GlobalSearch({ context }: { context: SearchContext }) {
  const client=useMemo(()=>createClient(),[])
  const dialog=useRef<HTMLDialogElement>(null)
  const input=useRef<HTMLInputElement>(null)
  const returnFocus=useRef<HTMLElement|null>(null)
  const [open,setOpen]=useState(false)
  const [query,setQuery]=useState('')
  const [filters,setFilters]=useState<SearchFilters>(defaultSearchFilters)
  const [groups,setGroups]=useState<SearchGroup[]>([])
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState('')
  const [retry,setRetry]=useState(0)
  const categories=useMemo(()=>availableSearchCategories(context),[context])
  const sources=useMemo(()=>visibleSearchSources(context),[context])
  const selected=sources.find(source=>source.category===filters.category)
  const pages=filters.scope==='records'?[]:findSearchPages(context,query,filters.category)
  const suggestions=suggestSearchCategories(context,query)
  const resultCount=groups.reduce((total,group)=>total+group.items.length,0)
  const failures=groups.filter(group=>group.error)

  function showSearch() {
    if(dialog.current?.open)return
    returnFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null
    dialog.current?.showModal();setOpen(true);input.current?.focus()
  }
  function closeSearch() { dialog.current?.close() }
  function followResult(event: MouseEvent<HTMLAnchorElement>, href: string) {
    closeSearch()
    // Settings initialises its tab from the URL on mount. A same-page search
    // destination must remount it, otherwise the previous tab stays selected.
    if(event.button===0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && window.location.pathname==='/dashboard/settings' && href.startsWith('/dashboard/settings?')) {
      event.preventDefault();window.location.assign(href)
    }
  }
  function chooseCategory(category: string, clearQuery=false) {
    setFilters({...defaultSearchFilters,category,scope:filters.scope});setGroups([]);setError('');setLoading(false)
    if(clearQuery)setQuery('')
  }
  function changeFilters(value: Partial<SearchFilters>) {
    setFilters(current=>({...current,...value,page:value.page??0}));setGroups([]);setError('');setLoading(false)
  }
  function changeQuery(value: string) {
    setQuery(value);setGroups([]);setError('');setLoading(false);setFilters(current=>({...current,page:0}))
  }
  useEffect(()=>{
    function shortcut(event: KeyboardEvent) {
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&!event.altKey){
        event.preventDefault()
        if(dialog.current?.open){input.current?.focus();return}
        returnFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null
        dialog.current?.showModal();setOpen(true);input.current?.focus()
      }
    }
    window.addEventListener('keydown',shortcut)
    return ()=>window.removeEventListener('keydown',shortcut)
  },[])
  useEffect(()=>{
    if(!open)return
    const previous=document.body.style.overflow
    document.body.style.overflow='hidden'
    return ()=>{document.body.style.overflow=previous}
  },[open])
  useEffect(()=>{
    if(!open || filters.scope==='pages' || (query.trim().length<2 && filters.category==='all'))return
    const controller=new AbortController()
    let current=true
    let timeout: ReturnType<typeof setTimeout>|undefined
    const debounce=setTimeout(async()=>{
      setLoading(true);setError('')
      timeout=setTimeout(()=>controller.abort(),10000)
      try {
        const result=await searchRecords(client,context,query,filters,controller.signal)
        if(current){setGroups(result);if(controller.signal.aborted)setError('Search took too long. Try a narrower category or retry.')}
      }catch(cause){if(current)setError(cause instanceof Error?cause.message:'Search could not be completed. Please retry.')}
      finally{if(current)setLoading(false);clearTimeout(timeout)}
    },250)
    return ()=>{current=false;controller.abort();clearTimeout(debounce);clearTimeout(timeout)}
  },[open,query,filters,context,client,retry])

  return <>
    <button type="button" aria-label="Search the Hub" aria-haspopup="dialog" onClick={showSearch}
      className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-border bg-surface-raised px-3 text-sm text-muted hover:border-accent hover:text-text lg:w-80 lg:justify-start">
      <Search size={17} className="shrink-0" aria-hidden="true"/><span className="hidden min-w-0 truncate text-left lg:inline">Search the Hub</span><kbd className="ml-auto hidden shrink-0 whitespace-nowrap text-xs xl:inline" aria-hidden="true">Ctrl K</kbd>
    </button>
    <dialog ref={dialog} aria-labelledby="hub-search-title" aria-describedby="hub-search-help"
      className="fixed m-auto max-h-[92dvh] w-[calc(100vw-1rem)] max-w-3xl overflow-hidden rounded-xl border border-border bg-surface p-0 text-text shadow-xl backdrop:bg-overlay"
      onClose={()=>{setOpen(false);setLoading(false);setGroups([]);returnFocus.current?.focus()}}
      onKeyDown={event=>{
        if(event.key!=='Tab')return
        const controls=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]')).filter(element=>element.getClientRects().length>0)
        const first=controls[0],last=controls.at(-1)
        if(event.shiftKey && document.activeElement===first){event.preventDefault();last?.focus()}
        else if(!event.shiftKey && document.activeElement===last){event.preventDefault();first?.focus()}
      }}
      onClick={event=>{if(event.target===dialog.current){const box=dialog.current.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)closeSearch()}}}>
      <div className="flex max-h-[92dvh] flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-border p-4 sm:px-6">
          <div><h2 id="hub-search-title" className="serif-display text-2xl">Search the Hub</h2><p id="hub-search-help" className="mt-1 text-sm text-muted">Find pages, tools and records available to your account.</p></div>
          <button type="button" aria-label="Close search" onClick={closeSearch} className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-border hover:bg-surface-muted"><X size={18}/></button>
        </div>
        <div className="overflow-y-auto overscroll-contain p-4 sm:p-6">
          <label htmlFor="hub-search-query" className="block text-sm font-semibold">Search words or record ID</label>
          <div className="global-search-shell mt-2 flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface-raised px-3">
            <Search size={18} className="shrink-0 text-accent" aria-hidden="true"/>
            <input ref={input} id="hub-search-query" type="text" inputMode="search" enterKeyHint="search" autoComplete="off" maxLength={120} value={query}
              onChange={event=>changeQuery(event.target.value)} placeholder="Try roll-call, printer, passport or a name"
              style={{border:0,outline:'none',boxShadow:'none',borderRadius:0,background:'transparent'}}
              className="min-h-11 min-w-0 flex-1 border-0 bg-transparent px-0 py-3 text-text"/>
            {query && <button type="button" aria-label="Clear search" className="grid min-h-11 min-w-11 place-items-center" onClick={()=>{changeQuery('');input.current?.focus()}}><X size={16}/></button>}
          </div>
          {suggestions.length>0 && <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Suggested categories"><span className="text-xs text-muted">Suggested:</span>{suggestions.map(item=><button key={item.id} type="button" className="min-h-11 rounded-full border border-border px-3 text-sm text-accent hover:bg-surface-muted" onClick={()=>chooseCategory(item.id,true)}>{item.label}</button>)}</div>}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">Search in<select className="mt-1 min-h-11 w-full rounded-lg border border-border bg-surface-raised px-3" aria-label="Search in" value={filters.scope} onChange={event=>changeFilters({scope:event.target.value as SearchFilters['scope']})}><option value="all">Pages, tools and records</option><option value="pages">Pages and tools</option><option value="records">Records only</option></select></label>
            <label className="text-sm font-semibold">Category<select className="mt-1 min-h-11 w-full rounded-lg border border-border bg-surface-raised px-3" aria-label="Category" value={filters.category} onChange={event=>chooseCategory(event.target.value)}><option value="all">All available categories</option>{[...new Set(categories.map(item=>item.section))].map(section=><optgroup key={section} label={section}>{categories.filter(item=>item.section===section).map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>)}</select></label>
          </div>
          {selected && filters.scope!=='pages' && <details className="mt-3 rounded-lg border border-border bg-surface-raised p-3">
            <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-accent"><SlidersHorizontal size={15} className="mr-2 inline" aria-hidden="true"/>Refine {selected.label.toLowerCase()}</summary>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {selected.statuses && <label className="text-sm">Status<select className="mt-1 min-h-11 w-full rounded border border-border px-3" aria-label="Status" value={filters.status} onChange={event=>changeFilters({status:event.target.value})}><option value="">Any status</option>{selected.statuses.map(status=><option key={status} value={status}>{status.replaceAll('_',' ')}</option>)}</select></label>}
              {selected.facet && <label className="text-sm">{selected.facet.label}<select className="mt-1 min-h-11 w-full rounded border border-border px-3" aria-label={selected.facet.label} value={filters.facet} onChange={event=>changeFilters({facet:event.target.value})}><option value="">Any {selected.facet.label.toLowerCase()}</option>{selected.facet.values.map(value=><option key={value} value={value}>{value.replaceAll('_',' ')}</option>)}</select></label>}
              {selected.date && <><p className="text-xs text-muted sm:col-span-2">Dates use {selected.date.replaceAll('_',' ')} in East Africa Time.</p><label className="text-sm">From date<input type="date" className="mt-1 min-h-11 w-full min-w-0 rounded border border-border px-3" value={filters.from} onChange={event=>changeFilters({from:event.target.value})}/></label><label className="text-sm">To date<input type="date" className="mt-1 min-h-11 w-full min-w-0 rounded border border-border px-3" value={filters.to} onChange={event=>changeFilters({to:event.target.value})}/></label></>}
              {selected.owner && <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={filters.mine} onChange={event=>changeFilters({mine:event.target.checked})}/>{selected.id==='tasks'?'Assigned to me':'My items'}</label>}
              <label className="text-sm">Sort records<select className="mt-1 min-h-11 w-full rounded border border-border px-3" aria-label="Sort records" value={filters.sort} onChange={event=>changeFilters({sort:event.target.value as SearchFilters['sort']})}><option value="relevance">Best match on this page</option><option value="name">Name</option>{selected.date && <option value="newest">Newest first</option>}</select></label>
            </div>
          </details>}
          <div className="mt-4 flex min-h-6 items-center justify-between gap-2 text-xs text-muted"><p role="status" aria-live="polite">{loading?<><Loader2 size={14} className="mr-1 inline animate-spin motion-reduce:animate-none"/>Searching records…</>:`${pages.length} page/tool matches · ${resultCount} record matches shown`}</p><button className="min-h-11 text-accent underline" type="button" onClick={()=>{setFilters(defaultSearchFilters);changeQuery('')}}>Reset search</button></div>
          {(error || failures.length>0) && <div className="my-3 rounded-lg border border-danger bg-danger/10 p-3 text-sm" role="alert"><p>{error || `${failures.map(group=>group.label).join(', ')} could not be searched. Other results are still available.`}</p><button className="mt-2 min-h-11 font-semibold text-accent underline" onClick={()=>setRetry(value=>value+1)}>Retry search</button></div>}
          {pages.length>0 && <section className="mt-3" aria-labelledby="search-pages-heading"><h3 id="search-pages-heading" className="mb-2 text-xs font-bold uppercase tracking-wider text-accent">Pages and tools</h3><ul className="divide-y divide-border rounded-lg border border-border bg-surface-raised">{pages.map(item=><li key={item.id}><Link href={item.href} onClick={event=>followResult(event,item.href)} className="flex min-h-11 items-center justify-between gap-3 p-3 hover:bg-surface-muted"><span className="min-w-0"><span className="block font-semibold">{item.label}</span><span className="mt-1 block text-xs text-muted">{item.description}</span></span><ArrowRight size={16} className="shrink-0 text-accent" aria-hidden="true"/></Link></li>)}</ul></section>}
          {groups.filter(group=>group.items.length>0).map(group=><section key={group.sourceId} className="mt-5" aria-label={group.label}><h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-accent">{group.label}</h3><ul className="divide-y divide-border rounded-lg border border-border bg-surface-raised">{group.items.map(item=><li key={item.id}><Link href={item.href} onClick={event=>followResult(event,item.href)} className="block min-h-11 break-words p-3 hover:bg-surface-muted"><span className="block font-semibold">{item.label}</span><span className="mt-1 block text-xs text-muted">{item.detail}</span></Link></li>)}</ul>{group.hasMore && filters.category==='all' && <button className="min-h-11 text-sm font-semibold text-accent underline" onClick={()=>chooseCategory(group.sourceId)}>More {group.label.toLowerCase()}</button>}</section>)}
          {selected && filters.scope!=='pages' && <div className="mt-4 flex items-center justify-between gap-2"><button type="button" disabled={loading||filters.page===0} className="btn-secondary disabled:opacity-50" onClick={()=>changeFilters({page:filters.page-1})}>Previous page</button><span className="text-xs text-muted">Page {filters.page+1}</span><button type="button" disabled={loading||!groups.some(group=>group.hasMore)} className="btn-secondary disabled:opacity-50" onClick={()=>changeFilters({page:filters.page+1})}>Next page</button></div>}
          {!loading && !error && !failures.length && !pages.length && !resultCount && <div className="mt-4 rounded-lg border border-border bg-surface-raised p-5"><p className="font-semibold">No matches in this selection</p><p className="mt-2 text-sm text-muted">Try fewer words, another category or remove a filter. Some tools may be unavailable to your role.</p></div>}
          {filters.scope!=='pages' && <p className="mt-5 text-xs leading-5 text-muted">{filters.category==='all'?'Type at least two characters to search records. Up to five matches per category are shown; choose a category to browse further.':'Records are shown in pages of 20. Titles, names and selected reference fields are searched.'} Guardian and safeguarding details are not included.</p>}
        </div>
      </div>
    </dialog>
  </>
}
