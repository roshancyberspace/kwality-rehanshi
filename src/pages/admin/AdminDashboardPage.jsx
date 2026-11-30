import { useEffect, useMemo, useRef, useState } from 'react'
import Swal from 'sweetalert2'
import Toast from '../../components/common/Toast'
import { Panel } from '../../components/admin/AdminUI'
import { adminApi } from '../../services/adminApi'
import { notify } from '../../utils/feedback'
import useRealtimeRefresh from '../../hooks/useRealtimeRefresh'
import AdminLayout from './components/AdminLayout'
import ErrorBoundary from '../../components/common/ErrorBoundary'
import ProcessingOverlay from './components/ProcessingOverlay'
import { AdminPageSkeleton } from '../../components/common/Shimmer'
import RecordModal from './components/RecordModal'
import AppContentMetadataModal from './components/AppContentMetadataModal'
import NotificationReportModal from './components/NotificationReportModal'
import { moduleConfigs } from './config/adminModules'
import { buildBackendUrl, buildStorageUrl } from '../../config/urls'
import AssignProfessionalView from './views/AssignProfessionalView'
import AdminUserPermissionsView from './views/AdminUserPermissionsView'
import AdminVendorDashboardView from './views/AdminVendorDashboardView'
import CrudModuleView from './views/CrudModuleView'
import DashboardView from './views/DashboardView'
import InvoiceSettingsView from './views/InvoiceSettingsView'
import PackageDetailSectionsView from './views/PackageDetailSectionsView'
import PagesView from './views/PagesView'
import ProfilesView from './views/ProfilesView'
import ReportsView from './views/ReportsView'
import RolesPermissionsView from './views/RolesPermissionsView'
import SettingsView from './views/SettingsView'
import LoginLogsView from './views/LoginLogsView'
import ChatbotSessionsView from './views/ChatbotSessionsView'
import { makeColumns as buildColumns } from './utils/adminColumns'
import { askConfirmation, askTextInput, showErrorAlert, showSuccessAlert } from './utils/confirmations'
import { preparePayload } from './utils/formPayload'
import { normalizeForInput, readRows } from './utils/formatters'
import { getAdminNotificationSound } from './utils/notifications'
import { broadcastRealtimeRefresh } from '../../utils/realtime'
import { invalidateAdminCache, rememberAdminCache } from '../../utils/adminDataCache'
import { canAccessModule, filterNavSectionsByPermissions, isSuperAdminProfile, normalizePermissions } from './utils/permissions'
import { slugify } from '../../utils/slugs'
import { ADMIN_NAV_ORDER_EVENT, adminNavSections, applySidebarNavOrder, parseSidebarNavOrder } from './config/adminNav'
import { getBuilderPicks, withBuilderSummary } from '../../utils/packageBuilder'
import BuilderPicksList from '../../components/common/BuilderPicksList'

const readPagination = (payload) => {
  if (!payload || !Array.isArray(payload.data)) return null

  return {
    current_page: payload.current_page,
    from: payload.from,
    last_page: payload.last_page,
    per_page: payload.per_page,
    to: payload.to,
    total: payload.total,
  }
}

const SERVER_PAGINATED_TABS = [
  'Service Packages',
  'Sub-Services',
  'Rate List',
  'Customers',
  'Partners',
  'Bookings',
  'Payments',
  'Booking Ledger',
  'Vendor Wallet',
  'Customer Wallet',
  'Wallet Transactions',
  'Payouts',
  'Vendor Jobs',
  'Saved Addresses',
  'Reviews',
  'Support Tickets',
  'Offers & Coupons',
  'App Content',
  'Notifications',
  'Admin Users',
]

const POLL_INTERVAL_MS = 20000

const humanizeOptionKey = (value) =>
  String(value || '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim()

// packageRoute: { mode: 'new' } or { mode: 'edit', id } when the URL is /admin/service-packages/new or /:id/edit;
// Service Packages are then added/edited on a full page instead of a popup.
function AdminDashboardPage({ appSettings = {}, authenticatedAdmin, onAdminProfileUpdated, onBackHome, onClosePackageEditor, onLogout, onOpenCustomerDetails, onOpenPackageEditor, onOpenPartnerDetails, onOpenPartnerEdit, packageRoute = null }) {
  const [activeTab, setActiveTab] = useState(() => window.sessionStorage.getItem('adminActiveTab') || 'Dashboard')
  const [datasets, setDatasets] = useState({})
  const [optionDatasets, setOptionDatasets] = useState({})
  // Values typed via "Custom..." are stored on the records; load them back so they show up in the dropdowns next time.
  const [savedFieldValues, setSavedFieldValues] = useState({})
  const [dashboardPayload, setDashboardPayload] = useState(null)
  const [dashboardRange, setDashboardRange] = useState({ from: '', preset: 'all', to: '' })
  const dashboardRangeRef = useRef(dashboardRange)
  const [reportsPayload, setReportsPayload] = useState(null)
  const [isFetching, setIsFetching] = useState(false)
  const [actionLoadingId, setActionLoadingId] = useState(null)
  const [error, setError] = useState('')
  const [modalState, setModalState] = useState(null)
  const [form, setForm] = useState({})
  const [tableSearch, setTableSearch] = useState('')
  const [tableFilters, setTableFilters] = useState({})
  const [serverPagination, setServerPagination] = useState({})
  const [globalSearch, setGlobalSearch] = useState('')
  const [notificationSummary, setNotificationSummary] = useState({ unread_count: 0, notifications: [] })
  const [roleViewMode, setRoleViewMode] = useState('list')
  const [permissionViewerAdmin, setPermissionViewerAdmin] = useState(null)
  const [appContentMetadataRecord, setAppContentMetadataRecord] = useState(null)
  const [notificationReport, setNotificationReport] = useState(null)
  const [bookingDetailsRecord, setBookingDetailsRecord] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)
  const [profileSaveMessage, setProfileSaveMessage] = useState('')
  const [passwordSaveMessage, setPasswordSaveMessage] = useState('')
  const [notificationState, setNotificationState] = useState(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  )
  const latestNotificationIdRef = useRef(null)
  const activeTabRef = useRef(activeTab)
  const lastFilterFetchKeyRef = useRef('')

  useEffect(() => {
    activeTabRef.current = activeTab
  }, [activeTab])

  const activeConfig = useMemo(() => {
    const config = moduleConfigs[activeTab]
    if (!config) return config

    return {
      ...config,
      fields: config.fields.map((field) => {
        if (field.savedOptions) {
          const presets = (field.options || []).map((option) => String(option.value ?? option))
          const learned = (savedFieldValues[`${activeTab}:${field.name}`] || []).filter((value) => !presets.includes(value))
          return learned.length ? { ...field, options: [...(field.options || []), ...learned] } : field
        }

        if (!field.optionsFrom) return field

        const sourceRecords = optionDatasets[field.optionsFrom] || []

        if (field.optionsDistinct) {
          const keyField = field.optionsDistinct === true ? (field.optionValue || field.name) : field.optionsDistinct
          const seen = new Map()
          const options = []

          sourceRecords.forEach((record) => {
            const raw = record?.[keyField]
            if (raw == null || String(raw).trim() === '') return
            const value = String(raw).trim()
            const serviceId = record.service_id ?? null
            const dedupeKey = `${serviceId ?? ''}::${value}`
            if (seen.has(dedupeKey)) {
              const existing = seen.get(dedupeKey)
              if (record.sub_service_id != null && !existing.sub_service_ids.includes(record.sub_service_id)) {
                existing.sub_service_ids.push(record.sub_service_id)
              }
              return
            }
            const option = {
              label: field.optionLabelMap?.[value] || humanizeOptionKey(value),
              value,
              service_id: serviceId,
              sub_service_ids: record.sub_service_id != null ? [record.sub_service_id] : [],
              category_id: record.category_id ?? null,
              partner_id: record.partner_id ?? null,
            }
            seen.set(dedupeKey, option)
            options.push(option)
          })

          const preferredOrder = Object.keys(field.optionLabelMap || {})
          options.sort((left, right) => {
            const leftIndex = preferredOrder.indexOf(left.value)
            const rightIndex = preferredOrder.indexOf(right.value)
            if (leftIndex !== -1 || rightIndex !== -1) {
              return (leftIndex === -1 ? Number.MAX_SAFE_INTEGER : leftIndex)
                - (rightIndex === -1 ? Number.MAX_SAFE_INTEGER : rightIndex)
            }
            return left.label.localeCompare(right.label)
          })

          return { ...field, options }
        }

        return {
          ...field,
          options: sourceRecords.map((record) => {
            const value = Number(record[field.optionValue] ?? record.id)
            const baseLabel = [
              record[field.optionLabel],
              record.name && field.optionLabel !== 'name' ? record.name : '',
              record.customer_name && field.optionLabel !== 'customer_name' ? record.customer_name : '',
              record.service_name && field.optionLabel !== 'service_name' ? record.service_name : '',
            ].filter(Boolean).join(' - ') || `#${record.id}`

            let partnerId = record.partner_id ?? null
            if (!partnerId && record.professional_name && field.optionsFrom === 'Bookings') {
              const partners = optionDatasets.Partners || []
              const matchedPartner = partners.find((partner) => String(partner.name) === String(record.professional_name))
              if (matchedPartner) partnerId = matchedPartner.id
            }

            let customerProfileId = record.customer_profile_id ?? null
            if (!customerProfileId && field.optionsFrom === 'Bookings') {
              const customers = optionDatasets.Customers || []
              const matchedCustomer = customers.find((customer) => record.customer_phone && String(customer.phone) === String(record.customer_phone))
                || customers.find((customer) => record.customer_name && String(customer.name) === String(record.customer_name))
              if (matchedCustomer) customerProfileId = matchedCustomer.id
            }

            return {
              label: field.type === 'multiselect' && !field.compact ? `${baseLabel} (ID: ${value})` : baseLabel,
              value,
              // Keep relation keys so dependent selects can filter (e.g. sub-services by service_id)
              service_id: record.service_id ?? null,
              sub_service_id: record.sub_service_id ?? null,
              category_id: record.category_id ?? null,
              partner_id: partnerId,
              customer_profile_id: customerProfileId,
              payment_status: record.payment_status ?? null,
              payment_method: record.payment_method ?? null,
              amount: record.amount ?? null,
              booking_no: record.booking_no ?? null,
              customer_name: record.customer_name ?? null,
              professional_name: record.professional_name ?? null,
              name: record.name ?? null,
            }
          }),
        }
      }),
    }
  }, [activeTab, optionDatasets, savedFieldValues])
  const currentAdminProfile = useMemo(() => {
    const adminUsers = datasets['Admin Users'] || []
    const roles = optionDatasets.Roles || datasets.Roles || []
    const storedProfile = authenticatedAdmin?.id
      ? adminUsers.find((adminUser) => String(adminUser.id) === String(authenticatedAdmin.id))
      : null
    const profile = storedProfile
      || authenticatedAdmin
      || adminUsers.find((adminUser) => `${adminUser.role_name || ''} ${adminUser.name || ''}`.toLowerCase().includes('super admin'))
      || adminUsers.find((adminUser) => `${adminUser.role_name || ''} ${adminUser.name || ''}`.toLowerCase().includes('admin'))
      || adminUsers[0]
    if (!profile) return profile

    const role = roles.find((item) => item.id === profile.role_id || item.name === profile.role_name)
    return {
      ...profile,
      permissions: normalizePermissions(role?.permissions).length ? normalizePermissions(role.permissions) : normalizePermissions(profile.permissions),
    }
  }, [authenticatedAdmin, datasets, optionDatasets.Roles])

  const [sidebarNavOrder, setSidebarNavOrder] = useState(() => parseSidebarNavOrder(appSettings?.admin?.sidebar_nav_order?.value))

  useEffect(() => {
    setSidebarNavOrder(parseSidebarNavOrder(appSettings?.admin?.sidebar_nav_order?.value))
  }, [appSettings?.admin?.sidebar_nav_order?.value])

  useEffect(() => {
    const onNavOrderUpdated = (event) => {
      setSidebarNavOrder(parseSidebarNavOrder(event.detail) || event.detail)
    }
    window.addEventListener(ADMIN_NAV_ORDER_EVENT, onNavOrderUpdated)
    return () => window.removeEventListener(ADMIN_NAV_ORDER_EVENT, onNavOrderUpdated)
  }, [])

  const visibleNavSections = useMemo(
    () => filterNavSectionsByPermissions(applySidebarNavOrder(adminNavSections, sidebarNavOrder), currentAdminProfile),
    [currentAdminProfile, sidebarNavOrder],
  )

  const loadModule = async (tab = activeTab, params = {}, options = {}) => {
    const config = moduleConfigs[tab]
    if (!config) return

    if (!options.silent) setIsFetching(true)
    setError('')
    try {
      const useServerPaging = SERVER_PAGINATED_TABS.includes(tab)
      const payload = await adminApi.list(config.endpoint, {
        per_page: useServerPaging ? (tab === 'Service Packages' ? 50 : 15) : 25,
        ...(options.lite ? { lite: 1 } : {}),
        ...params,
      })
      setDatasets((current) => ({ ...current, [tab]: readRows(payload) }))
      if (readPagination(payload)) {
        setServerPagination((current) => ({ ...current, [tab]: readPagination(payload) }))
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      if (!options.silent) setIsFetching(false)
    }
  }

  const loadOptionDataset = async (tab, options = {}) => {
    const config = moduleConfigs[tab]
    if (!config) return []

    const distinctColumn = options.distinctColumn || ''
    const cacheKey = distinctColumn ? `options:${tab}:distinct:${distinctColumn}` : `options:${tab}`
    if (options.force) invalidateAdminCache(cacheKey)

    const resolved = await rememberAdminCache(cacheKey, async () => {
      const payload = distinctColumn
        ? await adminApi.list(config.endpoint, {
          distinct: 1,
          column: distinctColumn,
          limit: 500,
        })
        : await adminApi.list(config.endpoint, {
          per_page: 'all',
          all: 1,
          lite: 1,
          options: 1,
          limit: 10000,
        })
      return readRows(payload)
    })

    setOptionDatasets((current) => ({ ...current, [tab]: resolved }))
    return resolved
  }

  const loadDashboardData = async (options = {}) => {
    if (!options.silent) setIsFetching(true)
    setError('')
    try {
      const activeRange = dashboardRangeRef.current
      // An empty/204 response comes back as null; treat it as "no data" instead of crashing the page.
      const payload = (await adminApi.dashboard({
        recent_limit: 8,
        ...(activeRange.from ? { from: activeRange.from, to: activeRange.to || activeRange.from } : {}),
      })) || {}
      setDashboardPayload(payload)
      setDatasets((current) => ({
        ...current,
        Bookings: payload.recent_bookings || [],
      }))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      if (!options.silent) setIsFetching(false)
    }
  }

  const loadReportsData = async (options = {}) => {
    if (!options.silent) setIsFetching(true)
    setError('')
    try {
      const payload = await adminApi.reports()
      setReportsPayload(payload)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      if (!options.silent) setIsFetching(false)
    }
  }

  const loadProfileData = async (options = {}) => {
    if (!options.silent) setIsFetching(true)
    setError('')
    try {
      await Promise.all([
        loadModule('Admin Users', { per_page: 50 }, { ...options, silent: true }),
        loadOptionDataset('Roles'),
      ])
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      if (!options.silent) setIsFetching(false)
    }
  }

  const loadNotificationSummary = async () => {
    try {
      const summary = await adminApi.notificationSummary()
      const latestId = summary.notifications?.[0]?.id || null
      const previousLatestId = latestNotificationIdRef.current

      if (previousLatestId && latestId && latestId !== previousLatestId) {
        // Check every notification that arrived since the last poll, not only the newest one.
        const fresh = (summary.notifications || []).filter((item) => Number(item.id) > Number(previousLatestId))
        const match = fresh.find((item) => getAdminNotificationSound(item))
        if (match) {
          // Sound and system notification are played by useAdminBookingAlerts (works in background tabs too).
          setToastMessage(match.title || 'New admin notification')
        }
      }

      latestNotificationIdRef.current = latestId
      setNotificationSummary(summary)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const loadSavedFieldValues = async (tab) => {
    const config = moduleConfigs[tab]
    const fields = (config?.fields || []).filter((field) => field.savedOptions)
    if (!config || !fields.length) return

    const entries = await Promise.all(fields.map(async (field) => {
      try {
        const payload = await adminApi.list(config.endpoint, { distinct: 1, column: field.name, limit: 500 })
        const values = readRows(payload)
          .map((row) => String(row?.[field.name] ?? row?.name ?? '').trim())
          .filter(Boolean)
        return [`${tab}:${field.name}`, [...new Set(values)]]
      } catch {
        return null
      }
    }))

    setSavedFieldValues((current) => ({ ...current, ...Object.fromEntries(entries.filter(Boolean)) }))
  }

  const loadActiveTabWithDependencies = async (tab, options = {}) => {
    const config = moduleConfigs[tab]
    const dependencyTabs = [
      ...new Set((config?.fields || [])
        .map((field) => field.optionsFrom)
        .filter(Boolean)),
    ].filter((dependencyTab) => {
      if (dependencyTab !== tab) return true
      // Same-module option sources (e.g. distinct category_key) still need a options load.
      return (config?.fields || []).some((field) => field.optionsFrom === tab && field.optionsDistinct)
    })

    if (!options.silent) setIsFetching(true)
    setError('')
    try {
      const loadMain = SERVER_PAGINATED_TABS.includes(tab)
        ? loadPaginatedModulePage(tab, serverPagination[tab]?.current_page || 1, { ...options, silent: true })
        : loadModule(tab, {}, { ...options, silent: true })

      await Promise.all([
        loadMain,
        loadSavedFieldValues(tab),
        ...dependencyTabs.map((dependencyTab) => {
          if (dependencyTab !== tab) return loadOptionDataset(dependencyTab)
          const field = (config?.fields || []).find((item) => item.optionsFrom === tab && item.optionsDistinct)
          const column = field?.optionsDistinct === true ? field.name : field?.optionsDistinct
          return loadOptionDataset(dependencyTab, column && !field?.optionsRelations ? { distinctColumn: column } : {})
        }),
      ])
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      if (!options.silent) setIsFetching(false)
    }
  }

  const loadPaginatedModulePage = async (tab, page = 1, options = {}) => {
    const config = moduleConfigs[tab]
    if (!config) return

    const status = tableFilters.status || ''
    const search = tableSearch.trim()
    const fromDate = tableFilters.from_date || ''
    const toDate = tableFilters.to_date || ''
    const extraFilters = Object.fromEntries(
      Object.entries(tableFilters || {}).filter(([key, value]) => (
        value
        && !['status', 'from_date', 'to_date'].includes(key)
      )),
    )

    if (!options.silent) setIsFetching(true)
    setError('')
    try {
      const payload = await adminApi.list(config.endpoint, {
        page,
        per_page: tab === 'Service Packages' ? 50 : 15,
        ...(search ? { q: search } : {}),
        ...(status ? { status } : {}),
        ...(fromDate ? { from_date: fromDate } : {}),
        ...(toDate ? { to_date: toDate } : {}),
        ...extraFilters,
      })
      setDatasets((current) => ({ ...current, [tab]: readRows(payload) }))
      setServerPagination((current) => ({ ...current, [tab]: readPagination(payload) }))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      if (!options.silent) setIsFetching(false)
    }
  }

  const loadWorkspaceForTab = async (tab = activeTab, options = {}) => {
    const silent = options.silent || false
    if (options.skipNotifications !== true) {
      loadNotificationSummary().catch(() => {})
    }

    if (['Settings', 'Invoice Setting', 'Vendor Dashboard', 'Package Detail Sections', 'AI Chatbot'].includes(tab)) {
      return
    }

    if (tab === 'Dashboard') {
      await loadDashboardData({ silent })
      return
    }

    if (tab === 'Reports') {
      await loadReportsData({ silent })
      return
    }

    if (tab === 'Profiles') {
      await loadProfileData({ silent })
      return
    }

    if (tab === 'Assign Professional') {
      await Promise.all([
        loadModule('Bookings', { per_page: 40, status: '' }, { silent }),
        loadOptionDataset('Partners'),
      ])
      return
    }

    if (tab === 'Service Packages') {
      const page = serverPagination['Service Packages']?.current_page || 1
      await Promise.all([
        loadPaginatedModulePage('Service Packages', page, { silent }),
        loadOptionDataset('Services'),
        loadOptionDataset('Sub-Services'),
        loadOptionDataset('Service Packages'),
      ])
      return
    }

    if (tab === 'Sub-Services') {
      await Promise.all([
        loadActiveTabWithDependencies(tab, { silent }),
        loadOptionDataset('Sub-Services'),
      ])
      return
    }

    if (tab === 'Rate List') {
      const page = serverPagination['Rate List']?.current_page || 1
      await Promise.all([
        loadPaginatedModulePage('Rate List', page, { silent }),
        loadOptionDataset('Services'),
        loadOptionDataset('Sub-Services'),
        loadOptionDataset('Service Packages'),
      ])
      return
    }

    await loadActiveTabWithDependencies(tab, { silent })
  }

  const refreshActiveWorkspace = async ({ source } = {}) => {
    // Poll only checks notifications — full reloads were freezing the panel every 5s.
    if (source === 'poll') {
      await loadNotificationSummary()
      if (activeTabRef.current === 'Dashboard') {
        await loadDashboardData({ silent: true })
      }
      return
    }

    const silent = source === 'broadcast'
    await loadWorkspaceForTab(activeTabRef.current, { silent })
  }

  useRealtimeRefresh({
    enabled: true,
    intervalMs: POLL_INTERVAL_MS,
    onRefresh: refreshActiveWorkspace,
    target: 'admin',
  })

  useEffect(() => {
    lastFilterFetchKeyRef.current = `${activeTab}|${tableSearch}|${JSON.stringify(tableFilters)}`
    loadWorkspaceForTab(activeTab, { silent: false })
  }, [activeTab])

  // Search/filter changes only — tab switches already load via loadWorkspaceForTab.
  useEffect(() => {
    const tab = activeTabRef.current
    if (!SERVER_PAGINATED_TABS.includes(tab)) return undefined

    const fetchKey = `${tab}|${tableSearch}|${JSON.stringify(tableFilters)}`
    if (fetchKey === lastFilterFetchKeyRef.current) return undefined
    lastFilterFetchKeyRef.current = fetchKey

    const timer = window.setTimeout(() => {
      loadPaginatedModulePage(tab, 1, { silent: true })
    }, 50)

    return () => window.clearTimeout(timer)
  }, [tableSearch, JSON.stringify(tableFilters)])

  useEffect(() => {
    if (!visibleNavSections.length || isSuperAdminProfile(currentAdminProfile)) return
    if (visibleNavSections.some((section) => section.items.some(([item]) => item === activeTab))) return

    const nextTab = visibleNavSections[0]?.items[0]?.[0] || 'Profiles'
    window.sessionStorage.setItem('adminActiveTab', nextTab)
    resetTableControls()
    setActiveTab(nextTab)
  }, [activeTab, currentAdminProfile, visibleNavSections])

  useEffect(() => {
    if (!toastMessage) return undefined

    const timer = window.setTimeout(() => setToastMessage(null), 2800)
    return () => window.clearTimeout(timer)
  }, [toastMessage])

  useEffect(() => {
    if (!error) return

    notify(error, { tone: 'error' })
  }, [error])

  const analytics = useMemo(() => {
    const stats = dashboardPayload?.stats || reportsPayload?.stats || {}
    const bookings = datasets.Bookings || []

    return {
      bookingRevenue: Number(stats.booking_revenue || 0),
      bookings,
      cashCollected: Number(stats.cash_collected || 0),
      completedBookings: Number(stats.completed_bookings || 0),
      ledgerRevenue: Number(stats.ledger_revenue || 0),
      ledgers: [],
      paidOut: Number(stats.paid_out || 0),
      paymentRevenue: Number(stats.payment_revenue || 0),
      payments: [],
      pendingBookings: Number(stats.pending_bookings || 0),
      platformFees: Number(stats.platform_fees || 0),
      totalRevenue: Number(stats.total_revenue || 0),
      vendorPayable: Number(stats.vendor_payable || 0),
      walletTransactions: [],
      wallets: [],
      withdrawalPending: Number(stats.withdrawal_pending || 0),
    }
  }, [dashboardPayload, datasets.Bookings, reportsPayload])

  const dashboardStats = useMemo(() => {
    const stats = dashboardPayload?.stats || reportsPayload?.stats || {}

    return [
      ['Total Revenue', `Rs. ${Number(stats.total_revenue || 0).toLocaleString('en-IN')}`, 'Paid bookings + posted payment records'],
      ['Total Bookings', Number(stats.total_bookings || 0), 'All service bookings'],
      ['Pending Bookings', Number(stats.pending_bookings || 0), 'Needs action'],
      ['Completed Bookings', Number(stats.completed_bookings || 0), 'Successfully delivered'],
      ['Cancelled Bookings', Number(stats.cancelled_bookings || 0), 'Cancelled booking records'],
      ['Customers', Number(stats.customers_count || 0), 'Registered customer profiles'],
      ['Partners', Number(stats.partners_count || stats.active_partners_count || 0), 'Partner records'],
      ['Services', Number(stats.services_count || 0), 'Service catalog records'],
      ['Packages', Number(stats.packages_count || 0), 'Service package records'],
      ['Paid Payments', `Rs. ${Number(stats.paid_payments || stats.payment_revenue || 0).toLocaleString('en-IN')}`, 'Successful payment records'],
      ['Pending Payments', `Rs. ${Number(stats.pending_payments || 0).toLocaleString('en-IN')}`, 'Unpaid payment records'],
      ['Active Professionals', Number(stats.active_partners_count || 0), 'Available partner records'],
      ['Platform Fees', `Rs. ${Number(stats.platform_fees || 0).toLocaleString('en-IN')}`, 'Commission earned'],
      ['Vendor Payable', `Rs. ${Number(stats.vendor_payable || 0).toLocaleString('en-IN')}`, 'Available vendor wallet balance'],
    ]
  }, [dashboardPayload, reportsPayload])

  const openEditor = async (record = null, { fromRoute = false } = {}) => {
    if (!activeConfig) return
    if (!canAccessModule(currentAdminProfile, activeTab, record ? 'edit' : 'create')) {
      showErrorAlert('Permission denied', 'This role does not have permission for this action.')
      return
    }

    // Service Packages open on their own page (URL), which then calls back here with fromRoute.
    if (activeTab === 'Service Packages' && onOpenPackageEditor && !fromRoute) {
      onOpenPackageEditor(record?.id ?? null)
      return
    }

    if (activeTab === 'Partners' && record?.id && onOpenPartnerEdit) {
      const confirmed = await askConfirmation({
        confirmButtonText: 'Open editor',
        text: 'Open the full partner edit page?',
        title: 'Edit partner',
      })
      if (!confirmed) return
      onOpenPartnerEdit(record.id)
      return
    }

    if (record && !fromRoute) {
      const confirmed = await askConfirmation({
        confirmButtonText: 'Edit record',
        text: 'Do you want to open this record for editing?',
        title: 'Edit confirmation',
      })
      if (!confirmed) return
    }

    setForm(
      activeConfig.fields.reduce((values, field) => {
        let initialValue = field.fromMetadata
          ? normalizeForInput(
            record?.metadata?.[field.name]
              ?? record?.metadata?.[field.name.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase())]
              ?? record?.[field.name],
            field.type,
          )
          : normalizeForInput(record?.[field.name], field.type)
        if (!record && field.autoGeneratePrefix) {
          initialValue = `${field.autoGeneratePrefix}${Math.floor(10000 + Math.random() * 90000)}`
        }
        if (
          record
          && field.name === 'partner_id'
          && (initialValue === '' || initialValue === null || initialValue === undefined)
          && record.partner_name
        ) {
          const partners = optionDatasets.Partners || datasets.Partners || []
          const matchedPartner = partners.find((partner) => String(partner.name) === String(record.partner_name))
          if (matchedPartner) initialValue = matchedPartner.id
        }
        if (!record && field.defaultValue !== undefined && (initialValue === '' || initialValue === null || initialValue === undefined)) {
          initialValue = field.defaultValue
        }
        if (!record && field.name === 'applies_to' && !initialValue) {
          initialValue = 'all'
        }
        if (field.name === 'applies_to' && !initialValue) {
          initialValue = 'all'
        }
        if (field.type === 'multiselect' && !Array.isArray(initialValue)) {
          initialValue = []
        }
        // Rating stored as number — keep select presets matching string options
        if (field.name === 'rating' && initialValue !== '' && initialValue !== null && initialValue !== undefined) {
          initialValue = String(initialValue)
        }
        if (
          record
          && field.name === 'booking_id'
          && (initialValue === '' || initialValue === null || initialValue === undefined)
          && record.metadata?.booking_no
        ) {
          initialValue = '__custom__'
        }
        if (
          record
          && field.name === 'booking_no'
          && (initialValue === '' || initialValue === null || initialValue === undefined)
        ) {
          initialValue = record.metadata?.booking_no || ''
        }
        if (field.name === 'entry_for') {
          if (record) {
            if (record.booking_id) {
              initialValue = record.wallet_type === 'Vendor' ? 'booking_vendor' : 'booking_customer'
            } else {
              initialValue = record.wallet_type === 'Vendor' ? 'vendor' : 'customer'
            }
          }
        }
        values[field.name] = initialValue
        return values
      }, {}),
    )
    setModalState({ mode: record ? 'edit' : 'add', record })

    // New record: pre-fill "Display order" with the next serial number from the database.
    if (!record && activeConfig?.endpoint && (activeConfig.fields || []).some((field) => field.name === 'sort_order')) {
      adminApi.list(activeConfig.endpoint, { next_sort_order: 1 })
        .then((payload) => {
          const next = Number(payload?.next)
          if (!Number.isFinite(next) || next < 1) return
          setForm((current) => {
            const typed = current.sort_order
            const untouched = typed === '' || typed === null || typed === undefined || Number(typed) === 0
            return untouched ? { ...current, sort_order: next } : current
          })
        })
        .catch(() => {})
    }
  }

  const closeModal = () => {
    setModalState(null)
    setForm({})
  }

  const updateFormField = (name, value) => {
    setForm((current) => {
      const next = { ...current, [name]: value }
      const slugField = activeConfig?.fields.find((field) => field.autoSlugFrom === name)

      if (slugField) {
        next[slugField.name] = slugify(value)
      }

      if (name === 'applies_to') {
        if (value !== 'category') next.category_ids = []
        if (value !== 'service') next.service_ids = []
        if (value !== 'package') next.service_package_ids = []
      }

      if (name === 'partner_id' && (activeConfig?.fields || []).some((field) => field.name === 'partner_name')) {
        const partnerOption = (activeConfig?.fields || [])
          .find((field) => field.name === 'partner_id')
          ?.options
          ?.find((option) => String(option.value) === String(value))
        next.partner_name = partnerOption?.label || partnerOption?.name || ''
      }

      const sourceField = (activeConfig?.fields || []).find((field) => field.name === name)
      if (sourceField?.copyFrom) {
        if (String(value) === '__custom__') {
          Object.keys(sourceField.copyFrom).forEach((target) => {
            next[target] = ''
          })
          next.booking_no = ''
        } else {
          const selectedOption = (sourceField.options || []).find((option) => String(option.value) === String(value))
          Object.entries(sourceField.copyFrom).forEach(([target, sourceKey]) => {
            const copied = selectedOption?.[sourceKey]
            if (copied == null || copied === '') {
              if (target === 'partner_name' && next.partner_name) return
              next[target] = ''
              return
            }
            next[target] = copied
          })
          const paymentNoField = (activeConfig?.fields || []).find((field) => field.name === 'payment_no' && field.autoGeneratePrefix)
          if (paymentNoField && selectedOption?.booking_no) {
            next.payment_no = `${paymentNoField.autoGeneratePrefix}${selectedOption.booking_no}`
          }
          if (name === 'booking_id' && sourceField.customSentinel && !sourceField.copyFrom?.booking_no) {
            next.booking_no = ''
          }
        }
      }

      if (name === 'entry_for') {
        const isBooking = String(value).startsWith('booking')
        next.wallet_type = value === 'vendor' || value === 'booking_vendor' ? 'Vendor' : 'Customer'
        if (!isBooking) {
          next.booking_id = ''
          next.booking_no = ''
        }
        if (value === 'vendor' || value === 'booking_vendor') next.customer_profile_id = ''
        if (value === 'customer' || value === 'booking_customer') next.partner_id = ''
      }

      if (name === 'booking_no' && String(current.booking_id) === '__custom__') {
        const paymentNoField = (activeConfig?.fields || []).find((field) => field.name === 'payment_no' && field.autoGeneratePrefix)
        const typed = String(value || '').trim()
        if (paymentNoField && typed) {
          next.payment_no = `${paymentNoField.autoGeneratePrefix}${typed}`
        }
      }

      ;(activeConfig?.fields || []).forEach((field) => {
        if (field.filterBy?.field !== name || !current[field.name]) return
        const stillValid = (field.options || []).some((option) => (
          String(option.value) === String(current[field.name])
          && String(option[field.filterBy.recordKey] ?? '') === String(value)
        ))
        if (stillValid) return
        next[field.name] = ''
        if (field.copyFrom) {
          Object.keys(field.copyFrom).forEach((target) => {
            if (target === 'partner_name' && name === 'partner_id') return
            next[target] = ''
          })
        }
      })

      // When parent service changes, clear dependent fields if they no longer match
      if (name === 'service_id' && activeTab === 'Service Packages') {
        const subServiceOptions = (activeConfig?.fields || []).find((field) => field.name === 'sub_service_id')?.options || []
        const stillValidSubService = subServiceOptions.some((option) => (
          String(option.value) === String(current.sub_service_id)
          && String(option.service_id ?? '') === String(value)
        ))
        if (!stillValidSubService) next.sub_service_id = ''

        const packageGroupOptions = (activeConfig?.fields || []).find((field) => field.name === 'category_key')?.options || []
        const stillValidGroup = packageGroupOptions.some((option) => (
          String(option.value) === String(current.category_key)
          && String(option.service_id ?? '') === String(value)
        ))
        if (!stillValidGroup) next.category_key = ''
      }

      return next
    })
  }

  const saveRecord = async (event) => {
    event.preventDefault()
    const isEditing = Boolean(modalState.record?.id)

    if (activeConfig.fields.some((f) => f.type === 'password')) {
      if (!isEditing || form.password || form.password_confirmation) {
        if (String(form.password || '').length < 8) {
          showErrorAlert('Validation Error', 'Password must be at least 8 characters long.')
          return
        }
        if (form.password !== form.password_confirmation) {
          showErrorAlert('Validation Error', 'Password and confirm password do not match.')
          return
        }
      }
    }

    const payload = preparePayload(activeConfig.fields, form)
    const confirmed = await askConfirmation({
      confirmButtonText: isEditing ? 'Update record' : 'Create record',
      text: isEditing ? 'Do you want to save these changes?' : 'Do you want to create this record?',
      title: isEditing ? 'Update confirmation' : 'Create confirmation',
    })
    if (!confirmed) return

    setActionLoadingId('action')
    try {
      if (modalState.record?.id) {
        await adminApi.update(activeConfig.endpoint, modalState.record.id, payload)
        setToastMessage('Record updated')
      } else {
        await adminApi.create(activeConfig.endpoint, payload)
        setToastMessage('Record created')
      }
      showSuccessAlert(isEditing ? 'Record updated' : 'Record created')
      if (isPackagePage) onClosePackageEditor?.()
      else closeModal()
      invalidateAdminCache(`options:${activeTab}`)
      const reloadTasks = [
        SERVER_PAGINATED_TABS.includes(activeTab)
          ? loadPaginatedModulePage(activeTab, serverPagination[activeTab]?.current_page || 1)
          : loadModule(activeTab),
      ]
      if ((activeConfig?.fields || []).some((field) => field.optionsFrom === activeTab && field.optionsDistinct)) {
        reloadTasks.push(loadOptionDataset(activeTab, { force: true }))
      }
      reloadTasks.push(loadSavedFieldValues(activeTab))
      await Promise.all(reloadTasks)
      broadcastRealtimeRefresh({ source: 'admin-record-save', targets: ['admin', 'customer', 'vendor'] })
    } catch (requestError) {
      setError(requestError.message)
      showErrorAlert('Action failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  const deleteRecord = async (record) => {
    if (!activeConfig) return
    if (!canAccessModule(currentAdminProfile, activeTab, 'delete')) {
      showErrorAlert('Permission denied', 'This role does not have permission for this action.')
      return
    }
    const confirmed = await askConfirmation({
      confirmButtonText: 'Delete record',
      text: 'This record will be permanently deleted.',
      title: 'Delete confirmation',
      tone: 'danger',
    })
    if (!confirmed) return

    setActionLoadingId('action')
    try {
      await adminApi.remove(activeConfig.endpoint, record.id)
      setToastMessage('Record deleted')
      showSuccessAlert('Record deleted')
      invalidateAdminCache(`options:${activeTab}`)
      const reloadTasks = [
        SERVER_PAGINATED_TABS.includes(activeTab)
          ? loadPaginatedModulePage(activeTab, serverPagination[activeTab]?.current_page || 1)
          : loadModule(activeTab),
      ]
      if ((activeConfig?.fields || []).some((field) => field.optionsFrom === activeTab && field.optionsDistinct)) {
        reloadTasks.push(loadOptionDataset(activeTab, { force: true }))
      }
      await Promise.all(reloadTasks)
      broadcastRealtimeRefresh({ source: 'admin-record-delete', targets: ['admin', 'customer', 'vendor'] })
    } catch (requestError) {
      setError(requestError.message)
      showErrorAlert('Delete failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  const assignPartner = async (booking, partner) => {
    const confirmed = await askConfirmation({
      confirmButtonText: 'Assign professional',
      text: `Assign ${partner.name} to ${booking.booking_no || booking.service_name}?`,
      title: 'Assignment confirmation',
    })
    if (!confirmed) return

    setActionLoadingId('action')
    try {
      const assigned = await adminApi.assignBooking(booking.id, partner.id)
      setToastMessage(`${partner.name} assigned to ${booking.booking_no || booking.id}`)
      const push = assigned?.push
      if (push?.status === 'sent') {
        showSuccessAlert(`Professional assigned - push sent to ${partner.name}`)
      } else if (push) {
        const reason = push.status === 'skipped'
          ? 'the vendor has not logged in on the mobile app yet'
          : (push.message || 'notification service error')
        showSuccessAlert('Professional assigned')
        notify(`Push notification was not delivered to ${partner.name}: ${reason}.`, { tone: 'error' })
      } else {
        showSuccessAlert('Professional assigned')
      }
      await Promise.all([loadModule('Bookings'), loadModule('Vendor Jobs'), loadNotificationSummary()])
      broadcastRealtimeRefresh({ bookingId: booking.id, source: 'admin-assigned-booking', targets: ['admin', 'customer', 'vendor'] })
    } catch (requestError) {
      setError(requestError.message)
      showErrorAlert('Assignment failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  const acceptBooking = async (booking) => {
    const confirmed = await askConfirmation({
      confirmButtonText: 'Accept booking',
      text: `${booking.booking_no || booking.service_name} will move to vendor assignment.`,
      title: 'Accept booking?',
    })
    if (!confirmed) return

    setActionLoadingId('action')
    try {
      await adminApi.acceptBooking(booking.id)
      setToastMessage('Booking accepted')
      showSuccessAlert('Booking accepted')
      await loadModule('Bookings')
      broadcastRealtimeRefresh({ bookingId: booking.id, source: 'admin-accepted-booking', targets: ['admin', 'customer', 'vendor'] })
    } catch (requestError) {
      setError(requestError.message)
      showErrorAlert('Accept failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  const rejectBooking = async (booking) => {
    const reason = await askTextInput({
      confirmButtonText: 'Reject booking',
      inputLabel: 'Rejection reason',
      inputPlaceholder: 'Example: Slot unavailable, customer asked to reschedule.',
      requiredMessage: 'Please enter a rejection reason.',
      text: `${booking.booking_no || booking.service_name} will be rejected with this reason.`,
      title: 'Reject booking?',
      tone: 'danger',
    })
    if (!reason) return

    setActionLoadingId('action')
    try {
      await adminApi.rejectBooking(booking.id, reason)
      setToastMessage('Booking rejected')
      showSuccessAlert('Booking rejected')
      await loadModule('Bookings')
      broadcastRealtimeRefresh({ bookingId: booking.id, source: 'admin-rejected-booking', targets: ['admin', 'customer', 'vendor'] })
    } catch (requestError) {
      setError(requestError.message)
      showErrorAlert('Reject failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  const cancelBooking = async (booking) => {
    const reason = await askTextInput({
      confirmButtonText: 'Cancel booking',
      inputLabel: 'Cancellation reason',
      inputPlaceholder: 'Example: Customer requested cancellation.',
      requiredMessage: 'Please enter a cancellation reason.',
      text: `${booking.booking_no || booking.service_name} will be cancelled and removed from active work.`,
      title: 'Cancel booking?',
      tone: 'danger',
    })
    if (!reason) return

    setActionLoadingId('action')
    try {
      await adminApi.cancelBooking(booking.id, reason)
      setToastMessage('Booking cancelled')
      showSuccessAlert('Booking cancelled')
      await Promise.all([loadModule('Bookings'), loadModule('Vendor Jobs'), loadNotificationSummary()])
      broadcastRealtimeRefresh({ bookingId: booking.id, source: 'admin-cancelled-booking', targets: ['admin', 'customer', 'vendor'] })
    } catch (requestError) {
      setError(requestError.message)
      showErrorAlert('Cancel failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  const handleReferralAction = async (referral, mode) => {
    let run
    if (mode === 'approve') {
      const confirmed = await askConfirmation({
        confirmButtonText: 'Approve & credit',
        text: `Rs. ${referral.bonus_amount} will be added to the wallet of ${referral.referrer_name}.`,
        title: 'Approve referral bonus?',
        tone: 'question',
      })
      if (!confirmed) return
      run = () => adminApi.referralApprove(referral.id)
    } else if (mode === 'reject') {
      const reason = await askTextInput({
        confirmButtonText: 'Reject referral',
        inputLabel: 'Reason',
        inputPlaceholder: 'Example: Duplicate or fake account.',
        requiredMessage: 'Please enter a reason.',
        text: referral.status === 'Credited' ? 'The credited bonus will be taken back from the vendor wallet.' : 'This referral will not earn a bonus.',
        title: 'Reject referral?',
        tone: 'danger',
      })
      if (!reason) return
      run = () => adminApi.referralReject(referral.id, reason)
    } else {
      const value = await askTextInput({
        confirmButtonText: 'Save amount',
        inputLabel: 'Bonus amount (Rs.)',
        inputPlaceholder: String(referral.bonus_amount || ''),
        requiredMessage: 'Please enter an amount.',
        text: referral.status === 'Credited' ? 'Only the difference will be posted to the vendor wallet.' : 'This amount will be credited when the referral is approved.',
        title: 'Adjust referral bonus',
        tone: 'question',
      })
      if (!value) return
      const amount = Number(value)
      if (!Number.isFinite(amount) || amount < 0) {
        showErrorAlert('Invalid amount', 'Enter a valid non-negative amount.')
        return
      }
      run = () => adminApi.referralAdjust(referral.id, amount)
    }

    setActionLoadingId('action')
    try {
      const result = await run()
      showSuccessAlert(`Referral ${String(result?.status || 'updated').toLowerCase()}`)
      await loadModule('Vendor Referrals')
    } catch (requestError) {
      setError(requestError.message)
      showErrorAlert('Referral update failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  const handlePayoutPaypal = async (payout, mode) => {
    setActionLoadingId('action')
    try {
      const result = mode === 'retry' ? await adminApi.payoutPaypalRetry(payout.id) : await adminApi.payoutPaypalRefresh(payout.id)
      const paypalStatus = result?.paypal_status || result?.status || 'updated'
      if (result?.paypal_error) {
        showErrorAlert('PayPal payout', result.paypal_error)
      } else {
        showSuccessAlert(`PayPal payout ${String(paypalStatus).toLowerCase().replace(/_/g, ' ')}`)
      }
      await loadModule('Payouts')
    } catch (requestError) {
      setError(requestError.message)
      showErrorAlert('PayPal payout failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  const saveProfile = async (endpoint, id, payload) => {
    if (!endpoint || !id) {
      showErrorAlert('Profile update failed', 'Profile ID is missing.')
      return
    }

    setActionLoadingId('action')
    setProfileSaveMessage('')
    try {
      const updatedProfile = await adminApi.update(endpoint, id, payload)
      onAdminProfileUpdated?.(updatedProfile)
      setDatasets((current) => ({
        ...current,
        'Admin Users': (current['Admin Users'] || []).map((u) => String(u.id) === String(id) ? { ...u, ...updatedProfile } : u),
      }))
      setToastMessage('Profile updated')
      setProfileSaveMessage('Profile updated successfully.')
      showSuccessAlert('Profile updated')
      await loadProfileData()
    } catch (requestError) {
      setError(requestError.message)
      setProfileSaveMessage(requestError.message)
      showErrorAlert('Profile update failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  const changeProfilePassword = async (id, payload) => {
    if (!id) {
      showErrorAlert('Password update failed', 'Profile ID is missing.')
      return
    }

    setActionLoadingId('action')
    setPasswordSaveMessage('')
    try {
      await adminApi.changeAdminPassword(id, payload)
      setToastMessage('Password updated')
      setPasswordSaveMessage('Password updated successfully.')
      showSuccessAlert('Password updated')
    } catch (requestError) {
      setError(requestError.message)
      setPasswordSaveMessage(requestError.message)
      showErrorAlert('Password update failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  const approvePartnerKyc = async (partner) => {
    const confirmed = await askConfirmation({
      confirmButtonText: 'Approve KYC',
      text: `${partner.name} will be able to login to the vendor panel after approval.`,
      title: 'Approve vendor KYC?',
    })
    if (!confirmed) return

    setActionLoadingId('action')
    try {
      await adminApi.approvePartnerKyc(partner.id)
      setToastMessage('Vendor KYC approved')
      showSuccessAlert('Vendor KYC approved')
      await loadModule('Partners')
    } catch (requestError) {
      setError(requestError.message)
      showErrorAlert('KYC approval failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  const rejectPartnerKyc = async (partner) => {
    const rejectionReason = await askTextInput({
      confirmButtonText: 'Reject KYC',
      inputLabel: 'Rejection reason',
      inputPlaceholder: 'Example: Aadhaar image is unclear, please upload again.',
      requiredMessage: 'Please enter a rejection reason.',
      text: `${partner.name} will not be able to login until KYC is approved.`,
      title: 'Reject vendor KYC?',
      tone: 'danger',
    })
    if (!rejectionReason) return

    setActionLoadingId('action')
    try {
      await adminApi.rejectPartnerKyc(partner.id, rejectionReason)
      setToastMessage('Vendor KYC rejected')
      showSuccessAlert('Vendor KYC rejected')
      await loadModule('Partners')
    } catch (requestError) {
      setError(requestError.message)
      showErrorAlert('KYC rejection failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  const updatePartnerRecord = async (partner, action, successMessage) => {
    if (!partner?.id) {
      showErrorAlert('Partner update failed', 'Partner ID is missing.')
      return
    }

    setActionLoadingId('action')
    try {
      await action(partner.id)
      setToastMessage(successMessage)
      showSuccessAlert(successMessage)
      await loadModule('Partners')
    } catch (requestError) {
      setError(requestError.message)
      showErrorAlert('Partner update failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  const changePartnerAvailability = async (partner, availability) => {
    if (!canAccessModule(currentAdminProfile, 'Partners', 'edit')) {
      showErrorAlert('Permission denied', 'This role does not have permission for this action.')
      return
    }
    const confirmed = await askConfirmation({
      confirmButtonText: `Set ${availability}`,
      text: `${partner.name} availability will be changed to ${availability}.`,
      title: 'Update availability?',
      tone: availability === 'Unavailable' ? 'danger' : 'question',
    })
    if (!confirmed) return

    await updatePartnerRecord(
      partner,
      (partnerId) => adminApi.updatePartnerAvailability(partnerId, availability),
      `Partner marked ${availability}`,
    )
  }

  const changePartnerStatus = async (partner, status) => {
    if (!canAccessModule(currentAdminProfile, 'Partners', 'edit')) {
      showErrorAlert('Permission denied', 'This role does not have permission for this action.')
      return
    }
    const confirmed = await askConfirmation({
      confirmButtonText: status === 'Active' ? 'Activate partner' : 'Deactivate partner',
      text: `${partner.name} account status will be changed to ${status}.`,
      title: 'Update partner status?',
      tone: status === 'Inactive' ? 'danger' : 'question',
    })
    if (!confirmed) return

    await updatePartnerRecord(
      partner,
      (partnerId) => adminApi.updatePartnerStatus(partnerId, status),
      `Partner status changed to ${status}`,
    )
  }

  const changeUserPassword = async (config, record) => {
    if (!isSuperAdminProfile(currentAdminProfile)) {
      showErrorAlert('Permission denied', 'Only Super Admin can change customer and partner passwords.')
      return
    }

    const targetType = config.endpoint === '/partners' ? 'partner' : 'customer'
    const targetName = record.name || record.business_name || record.email || `#${record.id}`
    const eyeSvg = '<svg width="16" height="16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>'
    const eyeOffSvg = '<svg width="16" height="16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24"><path d="M10.6 5.1A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2"/><path d="M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a10.4 10.4 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="m2 2 20 20"/></svg>'
    const result = await Swal.fire({
      cancelButtonColor: '#64748b',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#0054A6',
      confirmButtonText: 'Change Password',
      didOpen: (popup) => {
        popup.querySelectorAll('[data-toggle-password]').forEach((button) => {
          button.addEventListener('click', () => {
            const input = popup.querySelector(`#${button.dataset.togglePassword}`)
            if (!input) return
            const show = input.type === 'password'
            input.type = show ? 'text' : 'password'
            button.innerHTML = show ? eyeOffSvg : eyeSvg
            button.setAttribute('aria-label', show ? 'Hide password' : 'Show password')
          })
        })
      },
      customClass: {
        actions: 'admin-swal-actions',
        cancelButton: 'admin-swal-button admin-swal-cancel',
        confirmButton: 'admin-swal-button',
        htmlContainer: 'admin-swal-text',
        icon: 'admin-swal-icon',
        popup: 'admin-swal-popup',
        title: 'admin-swal-title',
      },
      focusConfirm: false,
      html: `
        <div class="grid gap-4 text-left">
          <label class="block">
            <span class="mb-2 block text-xs font-black uppercase tracking-wide text-slate-500">New password</span>
            <span style="position:relative;display:block;">
              <input id="admin-user-password" style="box-sizing:border-box;width:100%;margin:0;padding-right:2.5rem;" class="h-11 rounded-lg border border-slate-300 px-3 text-sm font-bold outline-none" type="password" minlength="8" autocomplete="new-password" />
              <button type="button" data-toggle-password="admin-user-password" aria-label="Show password" style="position:absolute;top:0;bottom:0;right:0;display:flex;align-items:center;padding:0 0.75rem;color:#94a3b8;background:none;border:0;cursor:pointer;">${eyeSvg}</button>
            </span>
          </label>
          <label class="block">
            <span class="mb-2 block text-xs font-black uppercase tracking-wide text-slate-500">Confirm password</span>
            <span style="position:relative;display:block;">
              <input id="admin-user-password-confirm" style="box-sizing:border-box;width:100%;margin:0;padding-right:2.5rem;" class="h-11 rounded-lg border border-slate-300 px-3 text-sm font-bold outline-none" type="password" minlength="8" autocomplete="new-password" />
              <button type="button" data-toggle-password="admin-user-password-confirm" aria-label="Show password" style="position:absolute;top:0;bottom:0;right:0;display:flex;align-items:center;padding:0 0.75rem;color:#94a3b8;background:none;border:0;cursor:pointer;">${eyeSvg}</button>
            </span>
          </label>
        </div>
      `,
      icon: 'question',
      preConfirm: () => {
        const password = document.getElementById('admin-user-password')?.value || ''
        const passwordConfirmation = document.getElementById('admin-user-password-confirm')?.value || ''
        if (password.length < 8) {
          Swal.showValidationMessage('Password must be at least 8 characters.')
          return false
        }
        if (password !== passwordConfirmation) {
          Swal.showValidationMessage('Password and confirmation do not match.')
          return false
        }
        return { password, password_confirmation: passwordConfirmation }
      },
      reverseButtons: true,
      showCancelButton: true,
      title: `Change password for ${targetName}?`,
    })

    if (!result.isConfirmed) return

    setActionLoadingId('action')
    try {
      if (targetType === 'partner') {
        await adminApi.changePartnerPassword(record.id, { ...result.value, admin_user_id: currentAdminProfile.id })
      } else {
        await adminApi.changeCustomerPassword(record.id, { ...result.value, admin_user_id: currentAdminProfile.id })
      }
      setToastMessage('Password updated')
      showSuccessAlert('Password updated')
      await loadModule(targetType === 'partner' ? 'Partners' : 'Customers')
    } catch (requestError) {
      setError(requestError.message)
      showErrorAlert('Password update failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  const handleNotificationClick = async () => {
    if (typeof Notification === 'undefined') {
      setToastMessage('Browser notifications are not supported in this browser.')
    } else if (Notification.permission === 'default') {
      const permission = await Notification.requestPermission()
      setNotificationState(permission)
    }

    if ((notificationSummary.unread_count || 0) > 0) {
      await adminApi.markNotificationsRead()
      await loadNotificationSummary()
      setToastMessage('Notifications marked as read')
    }
  }

  const openAuthenticatedProfileSettings = () => {
    window.sessionStorage.setItem('adminActiveTab', 'Profiles')
    resetTableControls()
    setActiveTab('Profiles')
  }
  const openInvoicePage = (order) => {
    const booking = order.metadata?.booking || order
    const id = booking.booking_no || booking.id || order.booking_no || order.id
    window.open(`/invoice/${encodeURIComponent(id)}`, '_blank')
  }

  const changeDashboardRange = (nextRange) => {
    dashboardRangeRef.current = nextRange
    setDashboardRange(nextRange)
    loadDashboardData({ silent: true }).catch(() => {})
  }

  const goToTab = (tab) => {
    window.sessionStorage.setItem('adminActiveTab', tab)
    resetTableControls()
    setActiveTab(tab)
  }

  const makeColumns = (config) => buildColumns(config, {
    onInvoice: openInvoicePage,
    actionLoadingId,
    appSettings,
    canChangeUserPasswords: isSuperAdminProfile(currentAdminProfile),
    onApproveKyc: approvePartnerKyc,
    onBookingCancel: cancelBooking,
    onBookingDetails: setBookingDetailsRecord,
    onChangeUserPassword: changeUserPassword,
    onCustomerDetails: (customer) => {
      if (!customer?.id) {
        showErrorAlert('Unable to open customer', 'Customer ID is missing.')
        return
      }

      onOpenCustomerDetails(customer.id)
    },
    onDelete: deleteRecord,
    onEdit: openEditor,
    onPartnerAvailabilityChange: changePartnerAvailability,
    onPartnerStatusChange: changePartnerStatus,
    onPayoutPaypal: handlePayoutPaypal,
    onReferralAction: handleReferralAction,
    onRejectKyc: rejectPartnerKyc,
    onView: (partner) => {
      if (!partner?.id) {
        showErrorAlert('Unable to open partner', 'Partner ID is missing.')
        return
      }

      onOpenPartnerDetails(partner.id)
    },
    onViewPermissions: (adminUser) => setPermissionViewerAdmin(adminUser),
    onViewMetadata: (record) => setAppContentMetadataRecord(record),
    onViewNotificationReport: async (record) => {
      if (!record?.id) return
      setActionLoadingId('action')
      try {
        const report = await adminApi.notificationReport(record.id)
        setNotificationReport(report)
      } catch (requestError) {
        showErrorAlert('Report unavailable', requestError.message)
      } finally {
        setActionLoadingId('')
      }
    },
  })

  const resetTableControls = () => {
    setTableSearch('')
    setTableFilters({})
    setServerPagination((current) => ({ ...current, [activeTab]: null }))
    setRoleViewMode('list')
    setPermissionViewerAdmin(null)
    setAppContentMetadataRecord(null)
  }

  const saveAppContentMetadata = async (record, updatedMetadata) => {
    setActionLoadingId('action')
    try {
      const payload = {
        type: record.type,
        title: record.title,
        subtitle: record.subtitle || '',
        body: record.body || '',
        image: record.image || '',
        button_text: record.button_text || '',
        button_url: record.button_url || '',
        sort_order: record.sort_order ?? null,
        status: record.status || 'Active',
        metadata: updatedMetadata,
      }
      await adminApi.update('/app-content', record.id, payload)
      showSuccessAlert('Metadata updated', 'App content metadata has been successfully updated.')
      setAppContentMetadataRecord(null)
      await loadModule('App Content')
      broadcastRealtimeRefresh({ source: 'admin-record-save', targets: ['admin', 'customer', 'vendor'] })
    } catch (requestError) {
      setError(requestError.message)
      showErrorAlert('Update failed', requestError.message)
    } finally {
      setActionLoadingId('')
    }
  }

  const saveRole = async (role) => {
    const isEditing = Boolean(role.id)
    const confirmed = await askConfirmation({
      confirmButtonText: isEditing ? 'Update role' : 'Create role',
      text: isEditing ? 'Do you want to save this role permission setup?' : 'Do you want to create this role?',
      title: isEditing ? 'Update role?' : 'Create role?',
    })
    if (!confirmed) return

    setActionLoadingId('action')
    try {
      const payload = {
        name: role.name,
        permissions: role.permissions || [],
        slug: role.slug || slugify(role.name),
        status: role.status || 'Active',
      }
      if (isEditing) {
        await adminApi.update('/roles', role.id, payload)
      } else {
        await adminApi.create('/roles', payload)
      }
      setToastMessage(isEditing ? 'Role updated' : 'Role created')
      showSuccessAlert(isEditing ? 'Role updated' : 'Role created')
      setRoleViewMode('list')
      await Promise.all([loadModule('Roles'), loadModule('Admin Users')])
    } catch (requestError) {
      setError(requestError.message)
      showErrorAlert('Role save failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  const deleteRole = async (role) => {
    const confirmed = await askConfirmation({
      confirmButtonText: 'Delete role',
      text: `${role.name} will be deleted permanently.`,
      title: 'Delete role?',
      tone: 'danger',
    })
    if (!confirmed) return

    setActionLoadingId('action')
    try {
      await adminApi.remove('/roles', role.id)
      setToastMessage('Role deleted')
      showSuccessAlert('Role deleted')
      await loadModule('Roles')
    } catch (requestError) {
      setError(requestError.message)
      showErrorAlert('Role delete failed', requestError.message)
    } finally {
      setActionLoadingId(null)
    }
  }

  // Keep the full-page package editor in step with the URL (open on /new or /:id/edit, close when leaving).
  const isPackagePage = Boolean(packageRoute)
  const openedPackageRouteRef = useRef('')
  // Route whose editor has already been shown on the Service Packages tab.
  const packageTabSyncedRef = useRef('')
  useEffect(() => {
    const routeKey = packageRoute ? `${packageRoute.mode}:${packageRoute.id ?? ''}` : ''
    if (!packageRoute) {
      packageTabSyncedRef.current = ''
      if (openedPackageRouteRef.current) {
        openedPackageRouteRef.current = ''
        closeModal()
      }
      return undefined
    }
    if (activeTab !== 'Service Packages') {
      // Editor was already open and the admin picked another tab (sidebar, search, notification...):
      // leave the editor URL so that tab shows, instead of snapping back to Service Packages.
      if (packageTabSyncedRef.current === routeKey) {
        onClosePackageEditor?.()
        return undefined
      }
      // Fresh deep link to the editor: switch to the Service Packages tab first.
      window.sessionStorage.setItem('adminActiveTab', 'Service Packages')
      setActiveTab('Service Packages')
      return undefined
    }
    packageTabSyncedRef.current = routeKey
    if (!activeConfig || openedPackageRouteRef.current === routeKey) return undefined
    openedPackageRouteRef.current = routeKey

    // Options loading re-runs this effect, so a stale load is detected by route key, not by effect cleanup.
    const isStillWanted = () => openedPackageRouteRef.current === routeKey
    if (packageRoute.mode === 'edit') {
      const cached = (datasets['Service Packages'] || []).find((row) => String(row.id) === String(packageRoute.id))
      Promise.resolve(cached || adminApi.show(activeConfig.endpoint, packageRoute.id))
        .then((record) => { if (isStillWanted()) openEditor(record, { fromRoute: true }) })
        .catch((requestError) => {
          if (!isStillWanted()) return
          showErrorAlert('Package not found', requestError.message)
          onClosePackageEditor?.()
        })
    } else {
      openEditor(null, { fromRoute: true })
    }
    return undefined
    // openEditor/closeModal are recreated every render; the route, tab and config are what matter here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packageRoute?.mode, packageRoute?.id, activeTab, activeConfig])

  const renderContent = () => {
    const hasCachedRows = Boolean(datasets[activeTab]?.length)
    if (isFetching && !hasCachedRows && !dashboardPayload && activeTab !== 'Package Detail Sections') {
      return <AdminPageSkeleton />
    }
    if (activeTab === 'Profiles') {
      return (
        <ProfilesView
          adminProfile={currentAdminProfile}
          isSaving={actionLoadingId === 'action'}
          onChangePassword={changeProfilePassword}
          onSaveProfile={saveProfile}
          passwordMessage={passwordSaveMessage}
          roles={optionDatasets.Roles || datasets.Roles || []}
          saveMessage={profileSaveMessage}
        />
      )
    }

    if (activeTab === 'Dashboard') {
      return <DashboardView range={dashboardRange} onRangeChange={changeDashboardRange} adminName={String(currentAdminProfile?.name || '').split(' ')[0]} dashboardPayload={dashboardPayload} dashboardStats={dashboardStats} datasets={datasets} globalSearch={globalSearch} onBookingDetails={setBookingDetailsRecord} onNavigate={goToTab} />
    }

    if (activeTab === 'Reports') {
      return <ReportsView analytics={analytics} dashboardStats={dashboardStats} reportsPayload={reportsPayload} />
    }

    if (activeTab === 'Assign Professional') {
      return (
        <AssignProfessionalView
          bookings={(datasets.Bookings || []).filter((booking) => !['Rejected', 'Completed', 'Cancelled'].includes(booking.status))}
          onAcceptBooking={acceptBooking}
          onAssignPartner={assignPartner}
          onRejectBooking={rejectBooking}
          partners={optionDatasets.Partners || datasets.Partners || []}
        />
      )
    }

    if (activeTab === 'Vendor Dashboard') {
      return <AdminVendorDashboardView appSettings={appSettings} />
    }

    if (activeTab === 'Package Detail Sections') {
      return <PackageDetailSectionsView onRefresh={() => {}} />
    }

    if (activeTab === 'Roles') {
      return (
        <RolesPermissionsView
          globalSearch={globalSearch}
          isSaving={actionLoadingId === 'action'}
          onBackToList={setRoleViewMode}
          onDelete={deleteRole}
          onSave={saveRole}
          roles={datasets.Roles || optionDatasets.Roles || []}
          viewMode={roleViewMode}
        />
      )
    }

    if (activeTab === 'Settings') {
      return <SettingsView />
    }

    if (activeTab === 'AI Chatbot') {
      return <ChatbotSessionsView canDelete={canAccessModule(currentAdminProfile, 'AI Chatbot', 'delete')} canReply={canAccessModule(currentAdminProfile, 'AI Chatbot', 'edit')} />
    }

    if (activeTab === 'Login Logs') {
      return <LoginLogsView authenticatedAdmin={authenticatedAdmin} />
    }

    if (activeTab === 'Pages') {
      return <PagesView />
    }

    if (activeTab === 'Invoice Setting') {
      return <InvoiceSettingsView />
    }

    if (activeConfig) {
      if (activeTab === 'Admin Users' && permissionViewerAdmin) {
        return (
          <AdminUserPermissionsView
            adminUser={permissionViewerAdmin}
            onBack={() => setPermissionViewerAdmin(null)}
          />
        )
      }

      return (
        <CrudModuleView
          activeTab={activeTab}
          config={activeConfig}
          globalSearch={globalSearch}
          makeColumns={makeColumns}
          onAdd={() => openEditor()}
          onApplyFilters={(nextFilters) => setTableFilters(nextFilters || {})}
          onClearFilters={resetTableControls}
          onDelete={deleteRecord}
          onEdit={openEditor}
          onFilterChange={(name, value) => setTableFilters((current) => ({ ...current, [name]: value }))}
          onPageChange={(page) => SERVER_PAGINATED_TABS.includes(activeTab) && loadPaginatedModulePage(activeTab, page, { silent: true })}
          onTableSearchChange={setTableSearch}
          pagination={SERVER_PAGINATED_TABS.includes(activeTab) ? serverPagination[activeTab] : undefined}
          rows={datasets[activeTab] || []}
          serverPaginated={SERVER_PAGINATED_TABS.includes(activeTab)}
          tableFilters={tableFilters}
          tableSearch={tableSearch}
        />
      )
    }

    return <Panel title={activeTab}><div className="p-5 text-sm font-semibold text-slate-500">Module API configuration pending.</div></Panel>
  }

  const openAdminTab = (tab, search = '') => {
    window.sessionStorage.setItem('adminActiveTab', tab)
    resetTableControls()
    setActiveTab(tab)
    setGlobalSearch(search)
  }

  // Opens what a bell notification is about: the booking, ticket, vendor, customer, package or coupon.
  const handleOpenNotification = async (notification) => {
    const meta = notification?.metadata || {}
    const relatedType = String(meta.related_type || meta.entity_type || '').toLowerCase()
    const bookingId = meta.booking_id || (relatedType === 'booking' ? meta.entity_id : null)

    if (bookingId) {
      try {
        setBookingDetailsRecord(await adminApi.show('/bookings', bookingId))
      } catch {
        // Booking deleted or not reachable: fall back to the bookings list filtered by its number.
        openAdminTab('Bookings', meta.booking_no || '')
      }
      return
    }
    if (meta.ticket_no || relatedType.includes('ticket') || relatedType.includes('help')) {
      openAdminTab('Support Tickets', meta.ticket_no || '')
    } else if (relatedType.includes('chatbot') || meta.chatbot_session_id) {
      openAdminTab('AI Chatbot')
    } else if (meta.partner_id && !Array.isArray(meta.partner_ids)) {
      onOpenPartnerDetails(meta.partner_id)
    } else if (meta.customer_id && !Array.isArray(meta.customer_ids)) {
      onOpenCustomerDetails(meta.customer_id)
    } else if (meta.package_id || meta.package_name) {
      openAdminTab('Service Packages', meta.package_name || '')
    } else if (meta.coupon_id || meta.coupon_code) {
      openAdminTab('Offers & Coupons', meta.coupon_code || '')
    } else {
      openAdminTab('Notifications', notification.title || '')
    }
  }

  const handleSelectSearchRecord = (category, record) => {
    if (category === 'Customers') {
      onOpenCustomerDetails(record.id)
    } else if (category === 'Partners') {
      onOpenPartnerDetails(record.id)
    } else if (category === 'Bookings') {
      setBookingDetailsRecord(record)
    } else if (category === 'Services' || category === 'Service Packages') {
      const tabName = category
      window.sessionStorage.setItem('adminActiveTab', tabName)
      resetTableControls()
      setActiveTab(tabName)
      setGlobalSearch(record.name || '')
    }
  }

  return (
    <>
      <AdminLayout
        activeTab={activeTab}
        adminProfile={currentAdminProfile}
        appSettings={appSettings}
        globalSearch={globalSearch}
        navSections={visibleNavSections}
        notificationUnreadCount={notificationSummary.unread_count || 0}
        notifications={notificationSummary.notifications || []}
        notificationState={notificationState}
        onBackHome={onBackHome}
        onGlobalSearchChange={setGlobalSearch}
        onLogout={onLogout}
        onNotificationClick={handleNotificationClick}
        onOpenNotification={handleOpenNotification}
        onOpenProfileSettings={openAuthenticatedProfileSettings}
        onSelectSearchRecord={handleSelectSearchRecord}
        onTabChange={(tab) => {
          // Same tab while the package editor is open (e.g. "Service Packages" again) = back to the list.
          if (isPackagePage && tab === activeTab) {
            onClosePackageEditor?.()
            return
          }
          window.sessionStorage.setItem('adminActiveTab', tab)
          resetTableControls()
          setActiveTab(tab)
        }}
        pageSubtitle={activeConfig?.subtitle || ({
          Dashboard: 'Live marketplace overview',
          Reports: 'Payment, booking, wallet and payout analytics',
          Profiles: 'Your admin account settings',
          Settings: 'App-wide website and checkout settings',
          Pages: 'Static CMS content pages',
          'Invoice Setting': 'GST invoice content and customer bill details',
          'Vendor Dashboard': 'Preview any vendor dashboard',
          'Package Detail Sections': 'Modal section content per service package',
          Roles: 'Role names and permission keys',
          'Assign Professional': 'Accept bookings and assign partners',
          'AI Chatbot': 'Website AI assistant chats, bookings and manual replies',
        }[activeTab] || '')}
      >
        <ErrorBoundary label={`admin:${activeTab}`} message="This tab could not be displayed. Try again, or open another tab." resetKeys={[activeTab]}>
          {isPackagePage ? (
            modalState ? (
              <RecordModal
                actionLoadingId={actionLoadingId}
                activeTab={activeTab}
                asPage
                config={activeConfig}
                form={form}
                modalState={modalState}
                onChange={updateFormField}
                onClose={() => onClosePackageEditor?.()}
                onSubmit={saveRecord}
              />
            ) : <AdminPageSkeleton />
          ) : renderContent()}
        </ErrorBoundary>
      </AdminLayout>

      

      <RecordModal
        actionLoadingId={actionLoadingId}
        activeTab={activeTab}
        config={activeConfig}
        form={form}
        modalState={activeTab === 'Package Detail Sections' || activeTab === 'Roles' || isPackagePage ? null : modalState}
        onChange={updateFormField}
        onClose={closeModal}
        onSubmit={saveRecord}
      />

      {bookingDetailsRecord && (
        <BookingDetailsModal
          record={bookingDetailsRecord}
          onClose={() => setBookingDetailsRecord(null)}
          onInvoice={() => openInvoicePage(bookingDetailsRecord)}
        />
      )}

      {appContentMetadataRecord && (
        <AppContentMetadataModal
          isSaving={actionLoadingId === 'action'}
          onClose={() => setAppContentMetadataRecord(null)}
          onSave={saveAppContentMetadata}
          record={appContentMetadataRecord}
        />
      )}

      {notificationReport && (
        <NotificationReportModal
          isResending={actionLoadingId === 'resend-notification'}
          onClose={() => setNotificationReport(null)}
          onResend={async () => {
            const id = notificationReport?.notification?.id
            if (!id) return
            setActionLoadingId('resend-notification')
            try {
              const report = await adminApi.resendNotification(id)
              setNotificationReport(report)
              showSuccessAlert('Resend complete', `${report.counts?.sent || 0} sent, ${report.counts?.failed || 0} failed.`)
              await loadModule('Notifications')
            } catch (requestError) {
              showErrorAlert('Resend failed', requestError.message)
            } finally {
              setActionLoadingId('')
            }
          }}
          report={notificationReport}
        />
      )}

      <Toast message={toastMessage} />
    </>
  )
}

function BookingDetailsModal({ onClose, onInvoice, record }) {
  const metadata = record.metadata || {}
  const items = Array.isArray(metadata.items) ? metadata.items : []
  const work = metadata.work || {}
  const bookingId = record.booking_no || metadata.booking_no || record.job_no || `#${record.id}`
  const paymentMethod = record.payment_method || metadata.payment_method || metadata.payment || record.payment_status || '-'
  const paymentStatus = record.payment_status || metadata.payment_status || '-'
  const schedule = formatBookingModalDate(record.scheduled_at || record.slot)
  const customerDetails = [
    ['Name', record.customer_name || record.customer || metadata.customer_name],
    ['Phone', record.customer_phone || metadata.customer_phone || metadata.phone],
    ['Customer ID', metadata.customer_id],
    ['Address', record.address || metadata.service_address?.street || metadata.service_address?.flat],
    ['City', metadata.service_address?.city],
    ['Location', formatModalLocation(metadata.service_location || metadata.customer_location || metadata.service_address?.location)],
  ].filter(([, value]) => value)
  const partnerIdVal = record.partner_id || metadata.assigned_partner?.id || metadata.partner_id
  const partnerCode = partnerIdVal ? `VEN-${String(partnerIdVal).padStart(5, '0')}` : null
  const partnerDetails = [
    ['Service', record.service_name || record.service],
    ['Professional', record.professional_name || record.partner_name || metadata.partner_name || metadata.assigned_partner?.name],
    ['Vendor Code', partnerCode],
    ['Partner ID', partnerIdVal],
    ['Status', record.status],
    ['Schedule', schedule],
    ['Priority', record.priority],
    ['Completed without OTP', metadata.otp_bypass ? `Reason: ${metadata.otp_bypass.reason}${metadata.otp_bypass.flag_customer ? ' (customer flagged)' : ''}` : null],
  ].filter(([, value]) => value)
  const mainServiceName = record.service_name || record.service
  let normalizedItems = items.map(item => {
    if (typeof item === 'string') return { name: item, price: 0, quantity: 1, amount: 0 };
    const price = Number(item.price || item.sale_price || item.amount || 0);
    const quantity = Number(item.quantity || 1);
    const picks = getBuilderPicks(item);
    return {
      // "Make your own package": plain name here, the picks are listed under it in the table.
      name: picks.length ? (item.name || item.service_name || item.title || 'Item') : withBuilderSummary(item.name || item.service_name || item.title || 'Item', item),
      picks,
      originalPrice: Number(item.original_price || 0),
      price: price,
      quantity: quantity,
      amount: Number(item.lineTotal || item.total) || (price * quantity)
    };
  });

  if (normalizedItems.length === 0) {
    normalizedItems = [{ name: mainServiceName || '-', price: record.amount || 0, quantity: 1, amount: record.amount || 0 }];
  }

  const serviceRows = normalizedItems.map((item, index) => ({
    amount: item.amount,
    name: item.name,
    picks: item.picks || [],
    originalPrice: item.originalPrice || 0,
    paymentMethod,
    paymentStatus,
    quantity: item.quantity,
    rate: item.price,
    serial: index + 1,
  }));
  const beforeMedia = [
    ...normalizeBookingMedia(work.before_photos, 'photo'),
    ...normalizeBookingMedia(work.before_videos, 'video'),
  ]
  const afterMedia = [
    ...normalizeBookingMedia(work.after_photos, 'photo'),
    ...normalizeBookingMedia(work.after_videos, 'video'),
  ]

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4 animate-modal-fade">
      <section className="max-h-[92vh] w-full max-w-5xl overflow-hidden rounded-lg bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <p className="text-xs font-medium uppercase text-[#67B529]">Complete booking details</p>
            <h2 className="mt-1 text-base font-medium text-slate-900">{bookingId}</h2>
          </div>
          <div className="flex gap-2">
            {!/cancel|reject/i.test(String(record?.status || '')) ? (
              <button className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700" onClick={onInvoice} type="button">
                View official invoice
              </button>
            ) : null}
            <button className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" onClick={onClose} type="button">
              Close
            </button>
          </div>
        </div>
        <div className="max-h-[calc(92vh-76px)] overflow-y-auto p-5 text-sm text-slate-700">
          <div className="grid gap-4 lg:grid-cols-2">
            <DetailSection rows={customerDetails} title="Customer details" />
            <DetailSection rows={partnerDetails} title="Service partner details" />
          </div>

          <div className="mt-4 overflow-hidden rounded-lg border border-slate-200">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium uppercase text-slate-500">Services and payment</div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-white text-xs font-medium uppercase text-slate-500">
                  <tr>
                    <th className="border-b border-slate-200 px-4 py-2">S.No.</th>
                    <th className="border-b border-slate-200 px-4 py-2">Service</th>
                    <th className="border-b border-slate-200 px-4 py-2">Qty</th>
                    <th className="border-b border-slate-200 px-4 py-2">Price</th>
                    <th className="border-b border-slate-200 px-4 py-2">Amount</th>
                    <th className="border-b border-slate-200 px-4 py-2">Payment method</th>
                    <th className="border-b border-slate-200 px-4 py-2">Payment status</th>
                  </tr>
                </thead>
                <tbody>
                  {serviceRows.map((item) => (
                    <tr className="align-top" key={`${item.serial}-${item.name}`}>
                      <td className="border-b border-slate-100 px-4 py-2">{item.serial}</td>
                      <td className="border-b border-slate-100 px-4 py-2 align-top">
                        <p className={item.picks.length ? 'font-semibold text-slate-900' : ''}>{item.name}</p>
                        {item.picks.length ? (
                          <div className="mt-1 max-w-sm">
                            <BuilderPicksList originalPrice={item.originalPrice} picks={item.picks} price={item.rate} />
                          </div>
                        ) : null}
                      </td>
                      <td className="border-b border-slate-100 px-4 py-2">{item.quantity}</td>
                      <td className="border-b border-slate-100 px-4 py-2">Rs. {item.rate}</td>
                      <td className="border-b border-slate-100 px-4 py-2">Rs. {item.amount}</td>
                      <td className="border-b border-slate-100 px-4 py-2">{item.paymentMethod}</td>
                      <td className="border-b border-slate-100 px-4 py-2">{item.paymentStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-slate-200 bg-slate-50/75 p-4 flex flex-col items-end text-sm">
              <div className="w-full max-w-sm space-y-2">
                <div className="flex justify-between font-semibold text-slate-700">
                  <span>Booking Base Amount:</span>
                  <span>Rs. {record.amount || 0}</span>
                </div>
                <div className="flex justify-between font-bold text-[#6338E0]">
                  <span>Professional Tip Amount (Separate):</span>
                  <span>Rs. {record.tip_amount || metadata.tip_amount || 0}</span>
                </div>
                <div className="border-t border-slate-200 pt-2 flex justify-between font-black text-slate-900 text-base">
                  <span>Total Amount (Booking + Tip):</span>
                  <span>Rs. {Number(record.amount || 0) + Number(record.tip_amount || metadata.tip_amount || 0)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <MediaSection items={beforeMedia} title="Before media" />
            <MediaSection items={afterMedia} title="After media" />
          </div>
        </div>
      </section>
    </div>
  )
}

function DetailSection({ rows, title }) {
  return (
    <section className="rounded-lg border border-slate-200">
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium uppercase text-slate-500">{title}</div>
      <div className="divide-y divide-slate-100">
        {rows.length ? rows.map(([label, value]) => (
          <div className="grid gap-2 px-4 py-1 sm:grid-cols-[140px_minmax(0,1fr)]" key={label}>
            <span className="text-slate-500">{label}</span>
            <span className="break-words text-slate-800">{value || '-'}</span>
          </div>
        )) : (
          <p className="px-4 py-3 text-slate-500">No details available.</p>
        )}
      </div>
    </section>
  )
}

function MediaSection({ items, title }) {
  return (
    <section className="rounded-lg border border-slate-200">
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium uppercase text-slate-500">{title}</div>
      {items.length ? (
        <div className="grid gap-3 p-3 sm:grid-cols-2">
          {items.map((item, index) => (
            <div className="overflow-hidden rounded-md border border-slate-200 bg-white" key={`${item.src || item.name}-${index}`}>
              {item.kind === 'video' ? (
                <video className="h-40 w-full bg-slate-100 object-contain" controls src={item.src} />
              ) : (
                <a href={item.src} rel="noreferrer" target="_blank">
                  <img alt={item.name || `${title} ${index + 1}`} className="h-40 w-full bg-slate-100 object-cover" src={item.src} />
                </a>
              )}
              <div className="px-3 py-2 text-xs text-slate-500">
                <p className="truncate">{item.name || `${item.kind} ${index + 1}`}</p>
                {item.uploaded_at && <p>{formatBookingModalDate(item.uploaded_at)}</p>}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="px-4 py-3 text-sm text-slate-500">No media uploaded.</p>
      )}
    </section>
  )
}

const normalizeBookingMedia = (items, fallbackKind) => {
  if (!Array.isArray(items)) return []

  return items.map((item, index) => {
    if (typeof item === 'string') {
      return {
        kind: fallbackKind,
        name: `${fallbackKind} ${index + 1}`,
        src: resolveBookingMediaUrl(item),
      }
    }

    return {
      kind: item.kind || (String(item.type || '').startsWith('video/') ? 'video' : fallbackKind),
      name: item.name,
      src: resolveBookingMediaUrl(item.preview || item.url || item.path),
      uploaded_at: item.uploaded_at,
    }
  }).filter((item) => item.src)
}

const resolveBookingMediaUrl = (value) => {
  if (!value) return ''
  const source = String(value)
  if (source.startsWith('data:') || source.startsWith('blob:') || /^https?:\/\//i.test(source)) return source
  const cleanSource = source.replace(/^\/+/, '')
  if (cleanSource.startsWith('storage/')) return buildStorageUrl(cleanSource)
  return buildBackendUrl(cleanSource)
}

const formatBookingModalDate = (value) => {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return date.toLocaleString('en-IN', {
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

const formatModalLocation = (location) => {
  if (!location?.latitude || !location?.longitude) return ''
  return `${Number(location.latitude).toFixed(6)}, ${Number(location.longitude).toFixed(6)}`
}

export default AdminDashboardPage
