import { useState } from 'react'
import { buildBackendUrl } from '../../config/urls'

const getInitials = (name = '') => {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')

  return initials || 'GU'
}

// Icon + label + value row for the desktop card (email, location).
function InfoRow({ icon, label, value }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-[#003F86]">
        <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">{icon}</svg>
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
        <p className="line-clamp-2 break-words text-sm font-medium leading-snug text-slate-800">{value}</p>
      </div>
    </div>
  )
}

// One action row (icon, label, chevron). Text sizes sit on spans: the global button font reset beats text-* on buttons.
function MenuButton({ danger = false, icon, label, onClick }) {
  return (
    <button
      className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition ${danger ? 'text-rose-600 hover:bg-rose-50' : 'text-slate-700 hover:bg-slate-50'}`}
      onClick={onClick}
      type="button"
    >
      <svg aria-hidden="true" className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">{icon}</svg>
      <span className="flex-1 text-sm font-semibold">{label}</span>
      {danger ? null : (
        <svg aria-hidden="true" className="h-4 w-4 text-slate-300" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg>
      )}
    </button>
  )
}

// sizeClass sizes the photo circle; badgeClass sizes and places the pencil badge on its edge.
function AvatarButton({
  badgeClass = 'bottom-0 right-0 h-6 w-6 lg:h-5 lg:w-5',
  initials,
  isUploading,
  onChangeProfilePicture,
  sizeClass = 'h-16 w-16 text-xl ring-1 ring-white/40 lg:h-14 lg:w-14 lg:text-base',
  user,
}) {
  const profileImage = buildBackendUrl(user?.metadata?.profile_picture || user?.metadata?.avatar_url || user?.avatar_url || user?.image || '')
  // Tracked per URL so a newly uploaded picture shows the loader again until it has loaded.
  const [loadedSrc, setLoadedSrc] = useState('')
  const [failedSrc, setFailedSrc] = useState('')
  const hasImage = Boolean(profileImage) && failedSrc !== profileImage
  const isImageLoading = hasImage && loadedSrc !== profileImage
  const showSpinner = isUploading || isImageLoading

  return (
    // The circle clips the photo; the pencil badge sits outside it so it is never cut off.
    <button
      aria-label="Update profile picture"
      className="group relative shrink-0 rounded-full"
      disabled={isUploading}
      onClick={onChangeProfilePicture}
      title="Update profile picture"
      type="button"
    >
      <span className={`relative block overflow-hidden rounded-full bg-white font-black text-[#003F86] ${sizeClass}`}>
      {hasImage ? (
        <img
          alt=""
          className={`h-full w-full object-cover transition-opacity duration-300 ${isImageLoading ? 'opacity-0' : 'opacity-100'}`}
          decoding="async"
          onError={() => setFailedSrc(profileImage)}
          onLoad={() => setLoadedSrc(profileImage)}
          // A cached image can finish before React attaches onLoad, so check it once mounted.
          ref={(image) => {
            if (image?.complete && image.naturalWidth > 0 && loadedSrc !== profileImage) setLoadedSrc(profileImage)
          }}
          src={profileImage}
        />
      ) : (
        <span className="grid h-full w-full place-items-center">{initials}</span>
      )}
      {showSpinner && (
        <span aria-label="Loading profile picture" className="absolute inset-0 grid place-items-center bg-slate-100" role="status">
          <span className="h-6 w-6 animate-spin rounded-full border-[3px] border-[#003F86]/20 border-t-[#003F86] lg:h-5 lg:w-5" />
        </span>
      )}
      </span>
      <span className={`absolute grid place-items-center rounded-full bg-[#003F86] text-white shadow-md ring-2 ring-white transition group-hover:bg-[#0054A6] ${badgeClass}`}>
        <svg aria-hidden="true" className="h-[55%] w-[55%]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" viewBox="0 0 24 24">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      </span>
    </button>
  )
}

function ProfileSidebar({ isProfilePictureUploading, locationLabel, onChangeProfilePicture, onEditProfile, onLogout, onRaiseTicket, onOpenCart, onMenuSelect, stats, user }) {
  const initials = getInitials(user.name)

  return (
    <aside className="h-fit lg:sticky lg:top-28">
      {/* Desktop card: cover strip with the photo overlapping it, details centred, actions as a menu. */}
      <div className="hidden overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm lg:block">
        <div className="h-20 bg-gradient-to-br from-[#003F86] via-[#0A4F9E] to-[#1E6FD9]" />

        <div className="-mt-11 flex flex-col items-center px-4 text-center">
          <AvatarButton
            initials={initials}
            isUploading={isProfilePictureUploading}
            onChangeProfilePicture={onChangeProfilePicture}
            badgeClass="bottom-0.5 right-0.5 h-7 w-7"
            sizeClass="h-[84px] w-[84px] text-2xl ring-4 ring-white shadow-md"
            user={user}
          />
          <h2 className="mt-2.5 max-w-full truncate text-lg font-bold leading-tight text-slate-900">{user.name || 'User'}</h2>
          <p className="mt-0.5 text-sm font-medium text-slate-500">{user.phone || 'Phone not added'}</p>
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#EEF9E8] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#3B7712]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#67B529]" />
            {user.status || 'Active'}
          </span>
        </div>

        {/* Counts */}
        <div className="mx-4 mt-4 grid grid-cols-3 divide-x divide-blue-100 rounded-xl bg-[#F6FBFF] py-2.5">
          {[
            ['Orders', stats.orders],
            ['Addresses', stats.addresses],
            ['Reviews', stats.reviews],
          ].map(([label, value]) => (
            <div className="min-w-0 text-center" key={label}>
              <p className="text-lg font-bold leading-tight text-[#003F86]">{value ?? 0}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{label}</p>
            </div>
          ))}
        </div>

        {/* Contact details */}
        <div className="mt-3 space-y-2.5 px-4">
          <InfoRow
            icon={<path d="M4 6h16v12H4zM4 7l8 6 8-6" />}
            label="Email"
            value={user.email || 'Not added'}
          />
          {locationLabel ? (
            <InfoRow
              icon={<><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>}
              label="Location"
              value={locationLabel}
            />
          ) : null}
        </div>

        {/* Actions */}
        <div className="mt-3 border-t border-slate-100 p-2">
          <MenuButton
            icon={<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />}
            label="Edit profile"
            onClick={onEditProfile}
          />
          {onRaiseTicket ? (
            <MenuButton
              icon={<><path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4Z" /><path d="M13 5v14" strokeDasharray="2 2" /></>}
              label="Raise a Ticket"
              onClick={onRaiseTicket}
            />
          ) : null}
          {onLogout ? (
            <MenuButton
              danger
              icon={<><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l-5-5 5-5M5 12h11" /></>}
              label="Logout"
              onClick={onLogout}
            />
          ) : null}
        </div>
      </div>

      <div className="bg-white lg:hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-6 pb-5">
          <div className="flex items-center gap-3">
            <div className="scale-75 origin-left">
              <AvatarButton initials={initials} isUploading={isProfilePictureUploading} onChangeProfilePicture={onChangeProfilePicture} user={user} />
            </div>
            <div>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900">{user.name || 'User'}</h2>
              <p className="mt-0.5 text-sm sm:text-base font-medium text-slate-500">{user.phone || user.email || '+91 0000000000'}</p>
            </div>
          </div>
          <button className="p-2 shrink-0" onClick={onEditProfile} type="button">
            <svg className="w-5 h-5 sm:w-6 sm:h-6 text-slate-800" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
            </svg>
          </button>
        </div>

        <div className="h-3 w-full bg-slate-50 border-t border-b border-slate-100/60" />

        {/* Menu Items */}
        <div className="py-2">
          {[
            { icon: <svg className="w-[22px] h-[22px]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>, label: 'My bookings', tab: 'bookings' },
           { icon: <svg className="w-[22px] h-[22px]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" /></svg>, label: 'My rating', tab: 'ratings' },
            { icon: <svg className="w-[22px] h-[22px]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>, label: 'Manage addresses', tab: 'addresses' },
            { icon: <svg className="w-[22px] h-[22px]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M18.364 5.636l-1.414 1.414A9 9 0 103.05 13.05l1.414-1.414a7 7 0 119.9-9.9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 8v4l2.5 1.5" /></svg>, label: 'Raise a Ticket', tab: 'raise_ticket' },
            { icon: <svg className="w-[22px] h-[22px]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>, label: 'Settings', tab: 'settings' },
          ].map((item, index) => (
            <button className="flex w-full items-center justify-between px-4 sm:px-6 py-4 hover:bg-slate-50 transition" key={index} onClick={() => onMenuSelect?.(item.tab)} type="button">
              <div className="flex items-center gap-5 text-slate-700">
                <span className="grid h-5 w-5 place-items-center text-slate-800 shrink-0">{item.icon}</span>
                <span className="text-[15px] sm:text-base font-normal">{item.label}</span>
              </div>
              <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" /></svg>
            </button>
          ))}
        </div>

        {/* Promo Card */}
     <div className="px-4 sm:px-6 py-3">
  <div className="rounded-xl bg-[#F5F2FE] p-5 relative overflow-hidden shadow-sm">
    <div className="relative z-10 w-[72%]">
      <h3 className="text-[15px] sm:text-base font-semibold text-slate-900">
        Book your service
      </h3>

      <p className="mt-1 text-xs sm:text-sm text-slate-700 leading-snug">
        Schedule your service in just a few taps and get professional assistance at your doorstep.
      </p>

      <button
        className="mt-3.5 rounded-lg bg-[#6744FF] px-4 py-2.5 text-[13px] sm:text-sm font-semibold text-white hover:bg-[#5835E5] transition"
        type="button"
      >
        Book Now
      </button>
    </div>

    <div className="absolute -right-3 -bottom-3 w-28 h-28">
      <svg
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M20 40H80V85C80 87.76 77.76 90 75 90H25C22.24 90 20 87.76 20 85V40Z"
          fill="#FFA5C6"
        />
        <path
          d="M15 30C15 27.24 17.24 25 20 25H80C82.76 25 85 27.24 85 30V40H15V30Z"
          fill="#FFA5C6"
        />
        <path d="M45 25V90H55V25H45Z" fill="#FF477E" />
        <path
          d="M47 25C47 15 35 15 35 20C35 25 45 25 47 25Z"
          stroke="#FF477E"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M53 25C53 15 65 15 65 20C65 25 55 25 53 25Z"
          stroke="#FF477E"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="25" cy="15" r="2" fill="#FFD166" />
        <circle cx="75" cy="20" r="1.5" fill="#FFD166" />
        <circle cx="85" cy="45" r="1.5" fill="#FFD166" />
      </svg>
    </div>
  </div>
</div>

        {/* Logout + Raise ticket */}
        {onLogout ? (
          <div className="px-4 sm:px-6 py-4 pb-8">
            <button className="w-full rounded-xl border border-slate-200 py-3 text-[15px] sm:text-base font-bold text-[#D33619] hover:bg-slate-50 transition shadow-sm" onClick={onLogout} type="button">
              Logout
            </button>
          </div>
        ) : null}
      </div>
    </aside>
  )
}

export default ProfileSidebar
