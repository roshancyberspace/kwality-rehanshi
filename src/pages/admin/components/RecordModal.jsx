import { useEffect, useMemo, useRef, useState } from 'react'
import { ActionButton, Modal } from '../../../components/admin/AdminUI'
import FieldControl from './FieldControl'

const CUSTOM_SELECT_VALUE = '__custom__'

function isEmptyValue(value) {
  if (value === null || value === undefined) return true
  if (typeof value === 'string') return value.trim() === ''
  if (Array.isArray(value)) return value.length === 0
  return false
}

function matchesShowWhen(showWhen, form) {
  if (!showWhen) return true
  const current = String(form[showWhen.field] ?? '')
  if (Array.isArray(showWhen.values)) {
    return showWhen.values.map(String).includes(current)
  }
  return current === String(showWhen.value)
}

// asPage: render as a full admin page (header with Back, no modal) instead of a popup.
function RecordModal({ actionLoadingId, activeTab, asPage = false, config, form, modalState, onChange, onClose, onSubmit }) {
  const formSteps = config?.formSteps || []
  const isMultiStep = formSteps.length > 0
  const [stepIndex, setStepIndex] = useState(0)
  const [stepError, setStepError] = useState('')
  const [saveArmed, setSaveArmed] = useState(!isMultiStep)
  const saveArmTimeoutRef = useRef(null)

  useEffect(() => {
    setStepIndex(0)
    setStepError('')
    setSaveArmed(!formSteps.length)
  }, [modalState?.mode, modalState?.record?.id, activeTab, formSteps.length])

  // Prevent Next→Save button swap / double-click from instantly submitting on last step
  useEffect(() => {
    if (!isMultiStep) {
      setSaveArmed(true)
      return undefined
    }

    const isLast = stepIndex >= formSteps.length - 1
    window.clearTimeout(saveArmTimeoutRef.current)

    if (!isLast) {
      setSaveArmed(false)
      return undefined
    }

    setSaveArmed(false)
    saveArmTimeoutRef.current = window.setTimeout(() => setSaveArmed(true), 400)
    return () => window.clearTimeout(saveArmTimeoutRef.current)
  }, [formSteps.length, isMultiStep, stepIndex])

  const currentStep = formSteps[stepIndex] || null
  const currentStepId = currentStep?.id
  const currentStepTitle = currentStep?.title
  const formSections = config?.formSections || []

  const visibleFields = useMemo(() => {
    if (!config) return []
    return config.fields.filter((field) => {
      if (field.hidden) return false
      if (field.hideOnCreate && modalState?.mode !== 'edit') return false
      if (field.hideOnEdit && modalState?.mode === 'edit') return false
      if (field.showWhen && !matchesShowWhen(field.showWhen, form)) {
        return false
      }
      if (isMultiStep && field.formStep && field.formStep !== currentStepId) {
        return false
      }
      return true
    }).map((field) => {
      // Step heading already says it (e.g. step "Options" with one "Options" field) — don't repeat the label.
      if (isMultiStep && currentStepTitle && field.label === currentStepTitle) {
        field = { ...field, hideLabel: true }
      }
      if (modalState?.mode === 'edit' && field.readOnlyOnEdit) {
        field = { ...field, readOnly: true }
      }
      if (field.readOnlyUnless) {
        field = {
          ...field,
          readOnly: String(form[field.readOnlyUnless.field] ?? '') !== String(field.readOnlyUnless.value),
        }
      }
      if (!field.filterBy) return field
      const parentValue = form[field.filterBy.field]
      if (!parentValue) {
        return { ...field, options: [], hint: field.emptyParentHint || field.hint || 'Select the parent field first' }
      }

      const currentValue = form[field.name]
      const excludeMap = field.filterBy.whereNotIn || {}
      const filtered = (field.options || []).filter((option) => {
        const optionParent = option[field.filterBy.recordKey]
        if (String(optionParent ?? '') !== String(parentValue)) return false
        // A record cannot pick itself (e.g. a package listing itself as its own option).
        if (field.filterBy.excludeSelf && modalState?.record?.id && String(option.value) === String(modalState.record.id)) return false
        return Object.entries(excludeMap).every(([key, values]) => {
          const raw = String(option[key] ?? '').toLowerCase()
          return !values.some((value) => String(value).toLowerCase() === raw)
        })
      })

      // Put options already used under the selected child (e.g. groups of the chosen sub-service) first.
      const priority = field.filterBy.prioritizeBy
      const priorityValue = priority ? form[priority.field] : ''
      if (priority && priorityValue) {
        const matches = (option) => (option[priority.optionKey] || []).map(String).includes(String(priorityValue))
        filtered.sort((left, right) => Number(matches(right)) - Number(matches(left)))
      }

      if (currentValue && !filtered.some((option) => String(option.value) === String(currentValue))) {
        const selected = (field.options || []).find((option) => String(option.value) === String(currentValue))
        if (selected) filtered.unshift(selected)
      }

      return { ...field, options: filtered }
    })
  }, [config, currentStepId, currentStepTitle, form, isMultiStep, modalState])

  if (!modalState || !config) return null

  const closeSmoothly = () => {
    window.setTimeout(onClose, asPage ? 0 : 180)
  }

  // inHeader fields sit beside the step heading (multi-step only); the rest go in the grid.
  const headerFields = isMultiStep ? visibleFields.filter((field) => field.inHeader) : []
  const gridFields = headerFields.length ? visibleFields.filter((field) => !field.inHeader) : visibleFields

  const isSaving = actionLoadingId === 'action'
  const isLastStep = !isMultiStep || stepIndex >= formSteps.length - 1

  const validateFields = (fields) => {
    const missing = fields.find((field) => {
      if (!field.required) return false
      const value = form[field.name]
      if (value === CUSTOM_SELECT_VALUE && !field.customSentinel) return true
      return isEmptyValue(value)
    })
    if (missing) {
      setStepError(`Please fill "${missing.label}" to continue.`)
      return false
    }
    setStepError('')
    return true
  }

  const validateCurrentStep = () => validateFields(visibleFields)

  const goNext = (event) => {
    event?.preventDefault?.()
    event?.stopPropagation?.()
    if (!validateCurrentStep()) return
    setStepIndex((current) => Math.min(current + 1, formSteps.length - 1))
  }

  const goBack = (event) => {
    event?.preventDefault?.()
    event?.stopPropagation?.()
    setStepError('')
    setStepIndex((current) => Math.max(current - 1, 0))
  }

  const requestSave = (event) => {
    event?.preventDefault?.()
    event?.stopPropagation?.()

    if (isMultiStep && !isLastStep) {
      goNext(event)
      return
    }

    // Ignore accidental submit right after landing on the last step
    if (isMultiStep && !saveArmed) return

    const allVisibleConfigFields = (config.fields || []).filter((field) => {
      if (field.hidden) return false
      if (field.hideOnCreate && modalState?.mode !== 'edit') return false
      if (field.hideOnEdit && modalState?.mode === 'edit') return false
      if (field.showWhen && !matchesShowWhen(field.showWhen, form)) {
        return false
      }
      return true
    })
    if (!validateFields(allVisibleConfigFields)) {
      const firstMissing = allVisibleConfigFields.find((field) => field.required && isEmptyValue(form[field.name]))
      if (firstMissing?.formStep && isMultiStep) {
        const targetIndex = formSteps.findIndex((step) => step.id === firstMissing.formStep)
        if (targetIndex >= 0) setStepIndex(targetIndex)
      }
      return
    }
    onSubmit(event)
  }

  // "Service Packages" -> "Service Package" for the Add/Edit heading.
  const singularTab = String(activeTab || '').replace(/(?<!s)s$/, '')
  const title = `${modalState.mode === 'edit' ? 'Edit' : 'Add'} ${singularTab}`
  const content = (
      <form className={asPage ? 'flex flex-col' : 'flex flex-col max-h-[88vh]'} onSubmit={requestSave}>
        {isMultiStep ? (
          <div className={`border-b border-slate-200 ${asPage ? 'px-6 py-4' : 'rounded-t-xl bg-slate-50/90 px-5 py-3'}`}>
            {/* Connected stepper: circle + label, joined by a line that turns green once passed */}
            <ol className="custom-thin-scrollbar flex items-center overflow-x-auto pb-1">
              {formSteps.map((step, index) => {
                const isActive = index === stepIndex
                const isDone = index < stepIndex
                const isLast = index === formSteps.length - 1
                return (
                  <li className={`flex items-center ${isLast ? 'shrink-0' : 'min-w-max flex-1'}`} key={step.id}>
                    <button
                      className="group flex shrink-0 items-center gap-2.5 rounded-lg py-1 pr-1 text-left"
                      onClick={() => {
                        if (index < stepIndex) {
                          setStepError('')
                          setStepIndex(index)
                        } else if (index > stepIndex && validateCurrentStep()) {
                          setStepIndex(index)
                        }
                      }}
                      type="button"
                    >
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-black transition ${
                          isActive
                            ? 'bg-[#67B529] text-white ring-4 ring-[#67B529]/15'
                            : isDone
                              ? 'bg-[#EEF9E8] text-[#4E9B1F] ring-1 ring-[#67B529]/40'
                              : 'bg-white text-slate-400 ring-1 ring-slate-300 group-hover:ring-slate-400'
                        }`}
                      >
                        {isDone ? '✓' : index + 1}
                      </span>
                      <span className={`whitespace-nowrap text-sm font-bold ${isActive ? 'text-slate-900' : isDone ? 'text-slate-700' : 'text-slate-400 group-hover:text-slate-600'}`}>
                        {step.title}
                      </span>
                    </button>
                    {!isLast ? (
                      <span className={`mx-3 h-0.5 min-w-6 flex-1 rounded-full ${isDone ? 'bg-[#67B529]' : 'bg-slate-200'}`} />
                    ) : null}
                  </li>
                )
              })}
            </ol>
          </div>
        ) : null}

        {isMultiStep && currentStep ? (
          <div className={`flex flex-wrap items-start justify-between gap-x-6 gap-y-3 ${asPage ? 'px-6 pt-5' : 'px-4 pt-4 sm:px-5'}`}>
            <div>
              <h3 className="text-base font-black text-slate-900">{currentStep.title}</h3>
              {currentStep.description ? <p className="mt-0.5 text-sm font-medium text-slate-500">{currentStep.description}</p> : null}
            </div>
            {headerFields.length ? (
              <div className="flex max-w-md flex-col gap-2">
                {headerFields.map((field) => (
                  <FieldControl field={field} key={field.name} onChange={onChange} value={form[field.name] ?? ''} />
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className={`grid flex-1 md:grid-cols-2 ${asPage ? 'gap-x-6 gap-y-4 px-6 pb-6 pt-4 xl:grid-cols-3' : 'max-h-[75vh] gap-3 overflow-y-auto custom-thin-scrollbar p-4 sm:p-5'}`}>
          {formSections.length ? formSections.map((section) => {
            const sectionFields = gridFields.filter((field) => field.formSection === section.id)
            if (!sectionFields.length) return null
            return (
              <section className="col-span-full rounded-xl border border-slate-200 bg-slate-50/70 p-3.5" key={section.id}>
                <h3 className="mb-2 text-sm font-bold text-slate-800">{section.title}</h3>
                <div className={`grid gap-3 md:grid-cols-2 ${asPage ? 'xl:grid-cols-3' : ''}`}>
                  {sectionFields.map((field) => {
                    const isEdit = modalState.mode === 'edit'
                    const isPassword = field.type === 'password'
                    const currentField = isEdit && isPassword ? {
                      ...field,
                      required: false,
                      label: `${field.label} (optional)`,
                    } : field

                    return (
                      <FieldControl
                        field={currentField}
                        key={field.name}
                        onChange={onChange}
                        value={form[field.name] ?? ''}
                      />
                    )
                  })}
                </div>
              </section>
            )
          }) : gridFields.map((field) => {
            const isEdit = modalState.mode === 'edit'
            const isPassword = field.type === 'password'
            const currentField = isEdit && isPassword ? {
              ...field,
              required: false,
              label: `${field.label} (optional)`,
            } : field

            return (
              <FieldControl
                field={currentField}
                key={field.name}
                onChange={onChange}
                value={form[field.name] ?? ''}
              />
            )
          })}
        </div>

        {stepError ? (
          <div className={`border-t border-amber-100 bg-amber-50 py-2 text-xs font-bold text-amber-800 ${asPage ? 'px-6' : 'px-5'}`}>
            {stepError}
          </div>
        ) : null}

        <div className={`flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 py-3 ${asPage ? 'sticky bottom-0 z-10 rounded-b-2xl bg-slate-50/95 px-6 backdrop-blur' : 'bg-slate-50/80 px-5'}`}>
          <div className="text-xs font-bold text-slate-400">
            {isMultiStep ? `Step ${stepIndex + 1} of ${formSteps.length}` : null}
          </div>
          <div className="flex gap-2">
            <ActionButton disabled={isSaving} onClick={closeSmoothly} type="button">Cancel</ActionButton>
            {isMultiStep && stepIndex > 0 ? (
              <ActionButton disabled={isSaving} onClick={goBack} type="button">Back</ActionButton>
            ) : null}
            {/* Keep both buttons mounted so Next→Save swap cannot auto-submit the same click */}
            {isMultiStep && !isLastStep ? (
              <ActionButton disabled={isSaving} onClick={goNext} tone="primary" type="button">
                Next
              </ActionButton>
            ) : null}
            {(!isMultiStep || isLastStep) ? (
              <ActionButton
                disabled={isSaving || (isMultiStep && !saveArmed)}
                isLoading={isSaving}
                onClick={requestSave}
                tone="primary"
                type="button"
              >
                Save
              </ActionButton>
            ) : null}
          </div>
        </div>
      </form>
  )

  if (asPage) {
    return (
      <div className="w-full">
        <div className="mb-4 flex items-center gap-1.5">
          <button
            aria-label={`Back to ${activeTab}`}
            className="grid h-8 shrink-0 place-items-center text-xl font-black text-slate-800 transition hover:text-[#4E9B1F]"
            onClick={onClose}
            title={`Back to ${activeTab}`}
            type="button"
          >
            <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.75" viewBox="0 0 24 24">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
          {/* Just the record's name; falls back to "Add/Edit …" when it has none (e.g. a new record). */}
          <h2 className="min-w-0 truncate text-base font-medium text-slate-700">
            {(modalState.mode === 'edit' && modalState.record?.name) || title}
          </h2>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">{content}</div>
      </div>
    )
  }

  return (
    <Modal noPadding onClose={onClose} title={title}>
      {content}
    </Modal>
  )
}

export default RecordModal
