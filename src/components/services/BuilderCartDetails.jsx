import { getBuilderPickLabels } from '../../utils/packageBuilder'

// Picks of a "Make your own package" cart line as a bulleted list, plus an "Edit package" link.
// Text sizes sit on inner spans: the global `button { font: inherit }` reset outranks Tailwind text-* on buttons.
// trailing: optional element (e.g. a quantity stepper) shown at the right of the Edit package row.
function BuilderCartDetails({ item, onEdit, size = 'sm', accent = 'text-[#003F86]', trailing = null }) {
  const labels = getBuilderPickLabels(item)
  if (!labels.length) return null
  const isLarge = size === 'md'

  return (
    <div className={isLarge ? 'mt-1.5' : 'mt-1'}>
      <ul className={`list-disc space-y-0.5 pl-4 leading-snug text-slate-500 marker:text-slate-300 ${isLarge ? 'text-xs sm:text-sm' : 'text-[11px]'}`}>
        {labels.map((label) => (
          <li key={label}>
            {label} <span className="text-slate-400">x1</span>
          </li>
        ))}
      </ul>
      {onEdit || trailing ? (
        <div className="mt-2 flex items-center justify-between gap-2">
          {onEdit ? (
            <button className={`inline-flex items-center gap-1 font-bold hover:underline ${accent}`} onClick={onEdit} type="button">
              <svg aria-hidden="true" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.25" viewBox="0 0 24 24">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
              </svg>
              <span className={isLarge ? 'text-xs sm:text-sm' : 'text-xs'}>Edit package</span>
            </button>
          ) : <span />}
          {trailing}
        </div>
      ) : null}
    </div>
  )
}

export default BuilderCartDetails
