import { LogOut, Menu, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import logo from '../assets/brand/logo.png'
import { adminNav, adminNavGroups } from './adminConfig'
import { useAdminAuth } from './AdminAuthProvider'
import { cn } from '../utils/cn'
import './admin-ui.css'
import { useDialogFocus } from '../hooks/useDialogFocus'

export function AdminLayout() {
  const [isOpen, setIsOpen] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const headerRef = useRef<HTMLElement>(null)
  const navigate = useNavigate()
  const location = useLocation()
  const { user, logout, can } = useAdminAuth()
  const allowedNav = adminNav.filter(item => can(item.permission))
  const current = allowedNav.find(item => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`))
  useDialogFocus(isOpen, sidebarRef, () => setIsOpen(false), closeRef, '(min-width: 1024px)')

  useEffect(() => {
    const header=headerRef.current
    const shell=header?.closest<HTMLElement>('.rf-admin')
    if(!header||!shell)return
    const update=()=>shell.style.setProperty('--admin-header-height',`${header.getBoundingClientRect().height}px`)
    update()
    const observer=new ResizeObserver(update)
    observer.observe(header)
    return()=>{observer.disconnect();shell.style.removeProperty('--admin-header-height')}
  },[])

  useEffect(() => { setIsOpen(false) }, [location.pathname])

  const handleLogout = async () => {
    try { await logout(); navigate('/admin/login', { replace: true }) }
    catch { /* Keep the session visible until server-side revocation succeeds. */ }
  }

  return <div className={cn('rf-admin bg-[#F7F3EC] font-sans text-[#292524]', location.pathname === '/admin/dashboard' && 'rf-admin--dashboard')}>
    {isOpen && <button className="fixed inset-0 z-40 bg-[#292524]/55 lg:hidden" onClick={() => setIsOpen(false)} type="button" aria-label="Close admin navigation overlay" />}
    <aside ref={sidebarRef} role={isOpen?'dialog':undefined} aria-modal={isOpen?true:undefined} className={cn('fixed inset-y-0 left-0 z-50 flex h-[100dvh] w-[264px] flex-col border-r border-white/10 bg-[#570F25] text-[#F7F3EC] transition-transform duration-200 lg:visible lg:translate-x-0', isOpen ? 'visible translate-x-0' : 'invisible -translate-x-full')} aria-label="Admin sidebar">
      <div className="flex h-[76px] shrink-0 items-center justify-between border-b border-white/10 px-5">
        <Link className="flex min-w-0 items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C39B4B]" to="/admin/dashboard">
          <img className="h-9 w-9 rounded-full bg-white object-contain" src={logo} alt="Royal Fusion logo" />
          <span className="min-w-0"><span className="block truncate font-serif text-[23px] font-semibold leading-none">Royal Fusion</span><span className="mt-1 block text-[9px] font-bold uppercase tracking-[0.25em] text-[#d7b776]">Administration</span></span>
        </Link>
        <button ref={closeRef} className="rounded p-2 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#C39B4B] lg:hidden" onClick={() => setIsOpen(false)} type="button" aria-label="Close admin menu"><X size={19} /></button>
      </div>
      <nav className="rf-admin__sidebar-scroll min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-3 py-4" aria-label="Admin navigation">
        {adminNavGroups.map(group => {
          const items = allowedNav.filter(item => item.group === group)
          if (!items.length) return null
          return <div key={group}>
            <p className="mb-1 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[#d0aa67]">{group}</p>
            <div className="space-y-0.5">{items.map(item => <NavLink key={item.to} to={item.to} onClick={() => setIsOpen(false)} className={({ isActive }) => cn('relative flex min-h-9 items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-semibold text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#C39B4B]', isActive && 'bg-[#751631] text-white before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-[#C39B4B]')}>
              <item.icon size={16} strokeWidth={1.8} className="shrink-0" aria-hidden="true" /><span className="truncate">{item.label}</span>
            </NavLink>)}</div>
          </div>
        })}
      </nav>
      <div className="shrink-0 border-t border-white/10 px-5 py-3 text-[11px] text-white/55">Secure management console</div>
    </aside>

    <div className="rf-admin__content min-w-0 lg:pl-[264px]">
      <header ref={headerRef} className="sticky top-0 z-30 flex min-h-[76px] items-center justify-between gap-3 border-b border-[#e7dfd4] bg-[#fffdfa]/95 px-4 backdrop-blur md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-[#e4d8c9] text-[#751631] hover:bg-[#F7F3EC] focus-visible:outline-2 focus-visible:outline-[#751631] lg:hidden" onClick={() => setIsOpen(true)} type="button" aria-label="Open admin menu" aria-expanded={isOpen}><Menu size={19} /></button>
          <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9d7937]">Administration / {current?.group ?? 'Overview'}</p><p className="truncate text-sm font-semibold text-[#751631]" title={current?.label ?? 'Dashboard Overview'}>{current?.label ?? 'Dashboard Overview'}</p></div>
        </div>
        <div className="flex shrink-0 items-center gap-2 md:gap-4">
          <div className="hidden max-w-44 text-right sm:block"><p className="truncate text-xs font-bold text-[#292524]" title={user?.name}>{user?.name}</p><p className="truncate text-[11px] text-[#746b64]" title={user?.email}>{user?.email}</p></div>
          <span className="grid h-9 w-9 place-items-center rounded-full border border-[#eadcc3] bg-[#F7F3EC] text-sm font-bold text-[#751631]" aria-label={`Signed in as ${user?.name ?? 'administrator'}, ${user?.email ?? ''}`}>{user?.name?.charAt(0).toUpperCase() ?? 'A'}</span>
          <button className="inline-flex items-center gap-2 rounded-md border border-[#d9c9b7] px-2.5 py-2 text-xs font-semibold text-[#751631] hover:bg-[#F7F3EC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#751631]" onClick={() => void handleLogout()} type="button"><LogOut size={15} /><span className="hidden sm:inline">Logout</span><span className="sr-only sm:hidden">Logout</span></button>
        </div>
      </header>
      <main className="min-w-0 p-4 md:p-6"><Outlet /></main>
    </div>
  </div>
}
