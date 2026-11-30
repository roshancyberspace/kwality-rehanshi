import { useEffect, useMemo, useState } from 'react'
import Footer from '../../components/layout/Footer'
import Navbar from '../../components/layout/Navbar'
import { buildApiUrl } from '../../config/urls'

const groupLabels = {
  annual: 'Annual plan',
  service: 'Service',
  repair: 'Repair & gas refill',
  install: 'Install & uninstall',
  general: 'Popular packages',
  waxing: 'Waxing',
  threading: 'Threading',
  'd-tan': 'D-Tan / Bleach',
  bleach: 'Bleach',
  'korean-facials': 'Korean Facials',
  facial: 'Facials',
  'face-cleanup': 'Face Cleanup',
  'manicure-pedicure': 'Pedicure / Manicure',
  'hair-cut-styling': 'Hair cut & styling',
}

function ItemRateListPage({
  appSettings = {},
  cartCount,
  isLoggedIn,
  locationLabel,
  onBackHome,
  onGlobalSearch,
  onLocationChange,
  onLogin,
  onLogout,
  onOpenCart,
  onOpenProfile,
  onSearchSuggestionSelect,
  searchSuggestions,
  services = [],
  user,
}) {
  const [rateItems, setRateItems] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  // Opened from a package ("View rate list"): lock the page to that one service instead of listing every service.
  const [lockedServiceId] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    const value = params.get('service_id') || params.get('serviceId')
    return value && !Number.isNaN(Number(value)) ? String(value) : ''
  })
  // Opened from a package: also narrow to its sub-service(s), e.g. "27" or "28,27" for a shortcut sub-service.
  const [lockedSubServiceIds] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return String(params.get('sub_service_id') || params.get('subServiceId') || '')
      .split(',')
      .map((value) => value.trim())
      .filter((value) => value && !Number.isNaN(Number(value)))
  })
  const [urlSubServiceName] = useState(() => new URLSearchParams(window.location.search).get('sub_service_name') || '')
  const [selectedServiceId, setSelectedServiceId] = useState(lockedServiceId || 'all')
  const [urlServiceName, setUrlServiceName] = useState('')
  const [urlPackageName, setUrlPackageName] = useState('')
  const [openGroups, setOpenGroups] = useState({})

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const serviceNameParam = params.get('service_name') || params.get('serviceName') || ''
    const packageNameParam = params.get('package_name') || params.get('packageName') || ''

    if (serviceNameParam) {
      setUrlServiceName(decodeURIComponent(serviceNameParam))
    }
    if (packageNameParam) {
      setUrlPackageName(decodeURIComponent(packageNameParam))
    }

    const fetchRateItems = async () => {
      setIsLoading(true)
      try {
        const response = await fetch(buildApiUrl('rate-items', { status: 'Active', per_page: 200 }))
        if (!response.ok) throw new Error('Failed to fetch rate items')
        const json = await response.json()
        const items = json.data?.items || json.data || []
        setRateItems(Array.isArray(items) ? items : [])
      } catch (error) {
        console.error('Error fetching rate items:', error)
        setRateItems([])
      } finally {
        setIsLoading(false)
      }
    }

    fetchRateItems()
  }, [])

  const filteredItems = useMemo(() => {
    return rateItems.filter((item) => {
      const matchesService = selectedServiceId === 'all' || String(item.service_id || item.service?.id) === String(selectedServiceId)
      // Opened for a sub-service: show only items linked to that sub-service (not every item of the main service).
      const itemSubServiceId = item.sub_service_id ? String(item.sub_service_id) : ''
      const matchesSubService = !lockedSubServiceIds.length || lockedSubServiceIds.includes(itemSubServiceId)
      const query = searchQuery.trim().toLowerCase()
      const matchesQuery = !query || String(item.name || '').toLowerCase().includes(query) || String(item.service?.name || '').toLowerCase().includes(query)
      return matchesService && matchesSubService && matchesQuery
    })
  }, [rateItems, selectedServiceId, lockedSubServiceIds, searchQuery])

  const groupedItems = useMemo(() => {
    const map = new Map()
    filteredItems.forEach((item) => {
      const heading = String(item.heading || '').trim()
      const groupKey = item.category_key || 'general'
      const key = heading ? `heading:${heading}` : groupKey
      if (!map.has(key)) {
        map.set(key, {
          key,
          label: heading || groupLabels[groupKey] || (/[A-Z\s]/.test(groupKey) ? groupKey : groupKey.replace(/[-_]/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())),
          items: [],
        })
      }
      map.get(key).items.push(item)
    })
    // Cheapest item first within each group.
    return Array.from(map.values()).map((group) => ({
      ...group,
      items: [...group.items].sort((first, second) => (Number(first.price) || 0) - (Number(second.price) || 0)),
    }))
  }, [filteredItems])

  const availableServices = useMemo(() => {
    const serviceMap = new Map()
    services.forEach((s) => {
      if (s?.id) serviceMap.set(String(s.id), s.name || `Service #${s.id}`)
    })
    rateItems.forEach((item) => {
      if (item.service_id && item.service?.name && !serviceMap.has(String(item.service_id))) {
        serviceMap.set(String(item.service_id), item.service.name)
      }
    })
    return Array.from(serviceMap.entries()).map(([id, name]) => ({ id, name }))
  }, [services, rateItems])

  const currentServiceLabel = useMemo(() => {
    if (selectedServiceId === 'all') return 'All Services & Spare Parts'
    const found = availableServices.find((s) => String(s.id) === String(selectedServiceId))
    const serviceLabel = found?.name || urlServiceName || `Service #${selectedServiceId}`
    // A sub-service page shows only the sub-service name.
    return urlSubServiceName || serviceLabel
  }, [selectedServiceId, availableServices, urlServiceName, urlSubServiceName])

  return (
    <main className="min-h-screen bg-[#F6FBFF] text-[#003F86]">
      <Navbar
        appSettings={appSettings}
        cartCount={cartCount}
        isLoggedIn={isLoggedIn}
        locationLabel={locationLabel}
        onBackHome={onBackHome}
        onGlobalSearch={onGlobalSearch}
        onLocationChange={onLocationChange}
        onLogin={onLogin}
        onLogout={onLogout}
        onOpenCart={onOpenCart}
        onOpenProfile={onOpenProfile}
        onSearchSuggestionSelect={onSearchSuggestionSelect}
        searchSuggestions={searchSuggestions}
        user={user}
      />

      {/* Header Banner */}
      <section className="relative overflow-hidden bg-[#003F86] py-4 text-white shadow-md">
        <div className="mx-auto max-w-7xl px-4 lg:px-6 relative z-10">
          <h1 className="text-lg md:text-2xl font-extrabold tracking-tight">
            {urlPackageName ? `${urlPackageName} - Spare Parts Rate List` : 'Item & Spare Parts Rate List'}
          </h1>
          <p className="mt-0.5 text-xs md:text-sm text-blue-100">
            {urlServiceName ? `${urlServiceName} · ` : ''}Official transparent rates for spare parts and extra items. No hidden charges.
          </p>
        </div>
      </section>

      {/* Filters and Search Bar */}
      <section className="mx-auto min-h-[55vh] max-w-7xl px-4 pt-4 pb-20 lg:px-6 lg:pb-28">
        <div className="flex flex-col gap-2.5">
          {/* Top: Service Filters */}
          {!lockedServiceId && <div className="border border-blue-200 bg-blue-50/40 p-2.5 rounded-lg">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-black text-[#003F86] uppercase tracking-wider mr-1">Filter Service:</span>
              <button
                className={`rounded-md px-2.5 py-1 text-xs font-bold border transition ${selectedServiceId === 'all' ? 'border-[#003F86] bg-[#003F86] text-white shadow-2xs' : 'border-blue-200 bg-white text-blue-900 hover:bg-blue-100/60'}`}
                onClick={() => setSelectedServiceId('all')}
                type="button"
              >
                All Items ({rateItems.length})
              </button>
              {availableServices.map((srv) => (
                <button
                  className={`rounded-md px-2.5 py-1 text-xs font-bold border transition ${String(selectedServiceId) === String(srv.id) ? 'border-[#003F86] bg-[#003F86] text-white shadow-2xs' : 'border-blue-200 bg-white text-blue-900 hover:bg-blue-100/60'}`}
                  key={srv.id}
                  onClick={() => setSelectedServiceId(String(srv.id))}
                  type="button"
                >
                  {srv.name}
                </button>
              ))}
            </div>
          </div>}

          {/* Bottom: Full-Width Search Bar */}
          <div className="w-full">
            <div className="relative w-full">
              <input
                className="w-full rounded-lg border border-blue-200 bg-white py-2 pl-9 pr-3 text-xs md:text-sm font-semibold text-blue-950 placeholder:text-slate-400 focus:border-[#003F86] focus:outline-none focus:ring-1 focus:ring-[#003F86]"
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search spare parts by name, hardware type or description..."
                type="text"
                value={searchQuery}
              />
              <span className="absolute left-2.5 top-2 text-sm text-slate-400">🔍</span>
            </div>
          </div>
        </div>

        {/* Current Filter Title & Status */}
        <div className="mt-3 flex items-center justify-between px-1">
          <h2 className="text-base md:text-lg font-bold text-[#003F86]">
            Showing Rates For: <span className="text-blue-600 font-extrabold">{currentServiceLabel}</span>
          </h2>
          <span className="text-[11px] font-semibold text-slate-500 bg-white px-2.5 py-0.5 rounded-full border border-blue-100 shadow-2xs">
            {filteredItems.length} {filteredItems.length === 1 ? 'item found' : 'items found'}
          </span>
        </div>

        {/* Rate Items Table - Bordered with Compact Spacing */}
        <div className="mt-2">
          {isLoading ? (
            <div className="py-12 text-center">
              <div className="inline-block h-6 w-6 animate-spin rounded-full border-3 border-[#003F86] border-t-transparent" />
              <p className="mt-2 text-xs font-semibold text-blue-800">Loading verified rate cards...</p>
            </div>
          ) : filteredItems.length > 0 ? (
            <div className="grid gap-4">
              {groupedItems.map((group) => {
                const isOpen = openGroups[group.key] ?? false
                return (
                  <div className="overflow-hidden rounded-md border border-slate-300" key={group.key}>
                    <button
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between bg-[#003F86] px-4 py-3.5 text-left text-sm font-semibold text-white"
                      onClick={() => setOpenGroups((current) => ({ ...current, [group.key]: !isOpen }))}
                      type="button"
                    >
                      <span>{group.label}</span>
                      <svg className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6" /></svg>
                    </button>
                    {isOpen && (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs md:text-sm">
                          <thead>
                            <tr className="font-bold text-slate-900">
                              <th className="border border-slate-300 px-3 py-2">Description</th>
                              <th className="w-[36%] border border-slate-300 px-3 py-2 text-center">Service Charge</th>
                            </tr>
                          </thead>
                          <tbody className="text-slate-800">
                            {group.items.map((item, idx) => (
                              <tr key={item.id || idx}>
                                <td className="border border-slate-300 px-3 py-2">{item.name}</td>
                                <td className="border border-slate-300 px-3 py-2 text-center">
                                  <div>₹{Number(item.price || 0)}</div>
                                  {Number(item.labour_charge) > 0 && <div>₹{Number(item.labour_charge)} (Labour)</div>}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="py-16 text-center text-slate-500 px-4">
              <p className="text-4xl">📭</p>
              <h3 className="mt-3 text-lg font-bold text-[#003F86]">No rate items found</h3>
              <p className="mt-1 text-sm">
                No spare parts or items match your selected service filter or search term.
              </p>
              {(!lockedServiceId && selectedServiceId !== 'all') || searchQuery ? (
                <button
                  className="mt-4 inline-flex items-center gap-1 rounded-md bg-[#003F86] px-4 py-2 text-xs font-bold text-white hover:bg-blue-900 transition"
                  onClick={() => {
                    if (!lockedServiceId) setSelectedServiceId('all')
                    setSearchQuery('')
                  }}
                  type="button"
                >
                  {lockedServiceId ? 'Clear search' : 'View All Rate Items'}
                </button>
              ) : null}
            </div>
          )}
        </div>
      </section>

      <Footer appSettings={appSettings} />
    </main>
  )
}

export default ItemRateListPage
