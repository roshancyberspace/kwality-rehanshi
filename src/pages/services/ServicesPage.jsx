import React, { useState } from 'react'
import Footer from '../../components/layout/Footer'
import Navbar from '../../components/layout/Navbar'
import SubServicesModal from '../../components/home/SubServicesModal'
import { ServiceCardGridSkeleton } from '../../components/common/Shimmer'
import { formatDisplayName } from '../../utils/displayText'
import { thumbImg } from '../../utils/thumbnails'

function ServicesPage({
  appSettings,
  cartCount,
  isLoggedIn,
  isContentLoading = false,
  locationLabel,
  onBackHome,
  onGlobalSearch,
  onLocationChange,
  onLogin,
  onLogout,
  onOpenCart,
  onOpenProfile,
  onOpenServiceDetails,
  onSearchSuggestionSelect,
  searchQuery = '',
  searchSuggestions,
  services = [],
  user,
}) {
  const [activeModalService, setActiveModalService] = useState(null)

  const normalizedSearchQuery = searchQuery.trim().toLowerCase()

  const visibleServices = services.filter((service) => {
    if (normalizedSearchQuery) {
      return [
        service.name,
        service.description,
        ...(service.includes || []),
        ...(service.packages || []).map((item) => item.name),
        ...(service.sub_services || service.subServices || []).map((item) => item.name),
      ].join(' ').toLowerCase().includes(normalizedSearchQuery)
    }
    return true
  })

  const handleServiceClick = (service) => {
    const subServices = service.sub_services || service.subServices || []
    if (subServices.length > 0) {
      setActiveModalService(service)
    } else {
      onOpenServiceDetails?.(service)
    }
  }

  return (
    <main className="min-h-screen bg-white text-[#1D1D1D] flex flex-col">
      <Navbar
        isLoggedIn={isLoggedIn}
        appSettings={appSettings}
        cartCount={cartCount}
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

      {/* Page header band */}
      <section className="border-b border-blue-100/70 bg-gradient-to-b from-[#EEF5FF] to-white">
        <div className="mx-auto flex max-w-7xl items-end justify-between gap-4 px-4 pb-6 pt-6 sm:px-6 sm:pb-8 sm:pt-10 lg:px-8">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#67B529] sm:text-xs">Home services</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#003F86] sm:text-4xl">
              {normalizedSearchQuery ? `Results for "${searchQuery}"` : 'All Services'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-500 sm:text-base">
              {normalizedSearchQuery
                ? `${visibleServices.length} service${visibleServices.length === 1 ? '' : 's'} found`
                : 'Pick a service to see what is included and book a professional.'}
            </p>
          </div>
          {onBackHome ? (
            <button
              aria-label="Back to home"
              className="group inline-flex shrink-0 items-center gap-1.5 rounded-full border border-blue-200 bg-white p-2.5 text-blue-700 shadow-sm transition hover:border-[#003F86] hover:text-[#003F86] sm:px-3.5 sm:py-2"
              onClick={onBackHome}
              type="button"
            >
              <svg className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M3 10.5 12 3l9 7.5" />
                <path d="M5 9.5V21h14V9.5" />
                <path d="M9 21v-6h6v6" />
              </svg>
              {/* Size on the span: the global button font reset overrides text-* on the button itself. */}
              <span className="hidden text-sm font-semibold sm:inline">Back to home</span>
            </button>
          ) : null}
        </div>
      </section>

      {/* Gap before the footer comes from the footer itself (mt-12 / lg:mt-16). */}
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 pb-10 pt-6 sm:px-6 sm:pb-10 sm:pt-10 lg:px-8">
        {isContentLoading && <ServiceCardGridSkeleton />}

        {!isContentLoading && !visibleServices.length && (
          <div className="border border-slate-200 py-16 text-center bg-slate-50 rounded-2xl">
            <h3 className="text-lg font-bold text-slate-800">No services found</h3>
            <p className="mt-2 text-sm text-slate-500">
              Try searching with different keywords.
            </p>
          </div>
        )}

        {!isContentLoading && visibleServices.length > 0 && (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 sm:gap-5 lg:grid-cols-5">
            {visibleServices.map((service) => {
              return (
                <button
                  key={service.id || service.slug || service.name}
                  type="button"
                  onClick={() => handleServiceClick(service)}
                  className="group relative flex flex-col items-center rounded-2xl border border-slate-200/80 bg-white px-2 pb-3 pt-3 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition duration-200 hover:-translate-y-1 hover:border-[#003F86]/25 hover:shadow-[0_12px_28px_-12px_rgba(0,63,134,0.35)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#003F86]/40 sm:px-4 sm:pb-5 sm:pt-5"
                >
                  {/* Icons come with white backgrounds, so they sit straight on the white card (no tinted tile). */}
                  <div className="flex h-16 w-16 items-center justify-center sm:h-24 sm:w-24">
                    <img loading="lazy" decoding="async"
                      src={service.image || '/sofacleing.webp'} {...thumbImg(service.image || '/sofacleing.webp', 120)}
                      alt={service.name}
                      className="h-14 w-14 object-contain transition duration-300 group-hover:scale-110 sm:h-20 sm:w-20"
                    />
                  </div>
                  <span className="mt-2.5 line-clamp-2 text-[11.5px] font-semibold leading-snug text-slate-800 transition-colors group-hover:text-[#003F86] sm:mt-3.5 sm:text-[15px] sm:font-bold">
                    {formatDisplayName(service.name)}
                  </span>
                  <span aria-hidden="true" className="absolute right-3 top-3 hidden h-6 w-6 place-items-center rounded-full bg-[#003F86] text-white opacity-0 transition duration-200 group-hover:opacity-100 sm:grid">
                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8" /></svg>
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <SubServicesModal
        service={activeModalService}
        onClose={() => setActiveModalService(null)}
        onSelectSubService={(subService, service) => {
          setActiveModalService(null)
          onOpenServiceDetails?.(service, subService)
        }}
      />

      <Footer appSettings={appSettings} services={services} />
    </main>
  )
}

export default ServicesPage
