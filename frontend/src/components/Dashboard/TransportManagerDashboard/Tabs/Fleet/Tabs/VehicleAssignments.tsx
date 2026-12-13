import React, { useCallback, useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import axios from 'axios'
import { API_BASE_URL } from '../../../../../../lib/api'
import type { RoleSection } from '../../../../dashboard.types'
import ListPagination, { LIST_PAGE_SIZE } from '../../../../shared/ListPagination'
import './VehicleAssignments.css'

interface VehicleRouteAssignment {
  id: number
  vehiclePlate: string
  routeId: number
  routeName: string
  routeCode: string
  timePeriod: 'Morning' | 'Evening' | 'Both'
  driverUserId: number | null
  driverName: string | null
  assistantUserId: number | null
  assistantName: string | null
  effectiveFrom: string
  effectiveTo: string | null
  status: 'Active' | 'Inactive' | 'Temporary'
  notes: string | null
}

interface Vehicle {
  plate_number: string
  model: string
  status: string
}

interface VehicleOptionResponse {
  plate_number?: string
  plateNumber?: string
  model?: string | null
  status?: string
}

interface Route {
  id: number
  route_name: string
  route_id: string
  status: string
}

interface RouteOptionResponse {
  id: number
  route_name?: string
  routeName?: string
  route_id?: string
  routeCode?: string
  status: string
}

interface Driver {
  id: number
  firstName: string
  lastName: string
  numberPlate?: string | null
}

interface Assistant {
  id: number
  firstName: string
  lastName: string
  numberPlate?: string | null
}

interface StaffMember {
  id: number
  firstName: string
  lastName: string
  role: string
  numberPlate?: string | null
}

interface AcademicYear {
  id: number
  name: string
  start_date: string
  end_date: string
  status: string
}

interface Props {
  section: RoleSection
}

type TimePeriod = 'Morning' | 'Evening' | 'Both'

const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

axiosInstance.interceptors.request.use((config) => {
  const token = localStorage.getItem('soho_auth_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

const getRequestErrorMessage = (error: unknown, fallback: string) =>
  axios.isAxiosError<{ message?: string }>(error)
    ? error.response?.data?.message || fallback
    : fallback

const normalizePlate = (plate: string | null | undefined) =>
  String(plate || '').replace(/\s+/g, '').toUpperCase()

const toDateInputValue = (value: string | Date | null | undefined) => {
  if (!value) return ''

  if (typeof value === 'string') {
    const dateOnly = /^(\d{4}-\d{2}-\d{2})$/.exec(value)
    if (dateOnly) return dateOnly[1]
  }

  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Returns the set of time periods a vehicle already has active assignments for.
 * "Both" expands to { Morning, Evening }.
 * `excludeAssignmentId` lets us ignore the assignment currently being edited.
 */
const getOccupiedPeriods = (
  assignments: VehicleRouteAssignment[],
  plate: string,
  excludeAssignmentId?: number | null,
): Set<'Morning' | 'Evening'> => {
  const target = normalizePlate(plate)
  const occupied = new Set<'Morning' | 'Evening'>()

  for (const assignment of assignments) {
    if (assignment.status !== 'Active') continue
    if (excludeAssignmentId != null && assignment.id === excludeAssignmentId) continue
    if (normalizePlate(assignment.vehiclePlate) !== target) continue

    if (assignment.timePeriod === 'Both') {
      occupied.add('Morning')
      occupied.add('Evening')
    } else {
      occupied.add(assignment.timePeriod)
    }
  }

  return occupied
}

/**
 * True when the vehicle is fully booked: has "Both", OR has both Morning and Evening.
 */
const isVehicleFullyBooked = (occupied: Set<'Morning' | 'Evening'>) =>
  occupied.has('Morning') && occupied.has('Evening')

const VehicleAssignments: React.FC<Props> = ({ section }) => {
  const [assignments, setAssignments] = useState<VehicleRouteAssignment[]>([])
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [routes, setRoutes] = useState<Route[]>([])
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [assistants, setAssistants] = useState<Assistant[]>([])
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedDate, setSelectedDate] = useState(toDateInputValue(new Date()))
  const [selectedPreset, setSelectedPreset] = useState<'manual' | 'term'>('manual')
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<'add' | 'edit'>('add')
  const [selectedAssignment, setSelectedAssignment] = useState<VehicleRouteAssignment | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Form states
  const [formData, setFormData] = useState({
    vehiclePlate: '',
    routeId: '',
    timePeriod: 'Both' as TimePeriod,
    driverUserId: '',
    assistantUserId: '',
    effectiveFrom: toDateInputValue(new Date()),
    effectiveTo: '',
    notes: ''
  })

  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)

      const [assignmentsRes, vehiclesRes, routesRes, staffRes, academicYearsRes] = await Promise.all([
        axiosInstance.get('/transport-manager/vehicle-assignments', { params: { date: selectedDate } }),
        axiosInstance.get('/number-plates/active'),
        axiosInstance.get('/transport-manager/routes'),
        axiosInstance.get('/transport-manager/staff'),
        axiosInstance.get('/transport-manager/academic-years')
      ])

      const assignmentData: VehicleRouteAssignment[] = assignmentsRes.data?.data || []
      setAssignments(assignmentData.map(assignment => ({
        ...assignment,
        effectiveFrom: toDateInputValue(assignment.effectiveFrom),
        effectiveTo: toDateInputValue(assignment.effectiveTo) || null,
      })))

      const vehicleOptions: VehicleOptionResponse[] = Array.isArray(vehiclesRes.data)
        ? vehiclesRes.data
        : vehiclesRes.data?.vehicles || []
      setVehicles(vehicleOptions.map(vehicle => ({
        plate_number: vehicle.plate_number || vehicle.plateNumber || '',
        model: vehicle.model || '',
        status: vehicle.status || '',
      })).filter(vehicle => vehicle.plate_number))

      const routeOptions: RouteOptionResponse[] =
        routesRes.data?.routes || routesRes.data?.data?.routes || []
      setRoutes(routeOptions.map(route => ({
        id: Number(route.id),
        route_name: route.route_name || route.routeName || '',
        route_id: route.route_id || route.routeCode || '',
        status: route.status,
      })).filter(route => route.id && route.route_id))

      const staff: StaffMember[] = staffRes.data?.staff || staffRes.data?.data?.staff || []
      setDrivers(staff.filter(member => member.role === 'Driver'))
      setAssistants(staff.filter(member => member.role === 'Bus Assistant'))

      const academicYearData: AcademicYear[] = academicYearsRes.data?.data || academicYearsRes.data || []
      setAcademicYears(academicYearData.map(year => ({
        ...year,
        start_date: toDateInputValue(year.start_date),
        end_date: toDateInputValue(year.end_date),
      })))
    } catch (err) {
      console.error('Error fetching data:', err)
      setError('Failed to load data. Please try again later.')
    } finally {
      setLoading(false)
    }
  }, [selectedDate])

  useEffect(() => {
    void fetchData()
  }, [fetchData])

  const handleOpenAddModal = () => {
    setModalMode('add')
    setSelectedPreset('manual')
    setFormError(null)
    setFormData({
      vehiclePlate: '',
      routeId: '',
      timePeriod: 'Both',
      driverUserId: '',
      assistantUserId: '',
      effectiveFrom: toDateInputValue(new Date()),
      effectiveTo: '',
      notes: ''
    })
    setIsModalOpen(true)
  }

  const handleOpenEditModal = (assignment: VehicleRouteAssignment) => {
    setModalMode('edit')
    setSelectedAssignment(assignment)
    setFormError(null)
    setFormData({
      vehiclePlate: assignment.vehiclePlate,
      routeId: assignment.routeId.toString(),
      timePeriod: assignment.timePeriod,
      driverUserId: assignment.driverUserId?.toString() || '',
      assistantUserId: assignment.assistantUserId?.toString() || '',
      effectiveFrom: assignment.effectiveFrom,
      effectiveTo: assignment.effectiveTo || '',
      notes: assignment.notes || ''
    })
    setIsModalOpen(true)
  }

  const handleCloseModal = () => {
    setIsModalOpen(false)
    setSelectedAssignment(null)
    setFormError(null)
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target
    if (name === 'vehiclePlate') {
      const selectedPlate = normalizePlate(value)
      const matchingDriver = drivers.find(driver =>
        normalizePlate(driver.numberPlate) === selectedPlate &&
        !assignments.some(assignment =>
          assignment.driverUserId === driver.id &&
          normalizePlate(assignment.vehiclePlate) !== selectedPlate
        )
      )
      const matchingAssistant = assistants.find(assistant =>
        normalizePlate(assistant.numberPlate) === selectedPlate &&
        !assignments.some(assignment =>
          assignment.assistantUserId === assistant.id &&
          normalizePlate(assignment.vehiclePlate) !== selectedPlate
        )
      )

      // If the user picks a vehicle while on a now-unavailable period, reset period.
      const excludeId = modalMode === 'edit' ? selectedAssignment?.id ?? null : null
      const occupied = getOccupiedPeriods(assignments, value, excludeId)
      const periodStillValid =
        formData.timePeriod !== 'Both' && !occupied.has(formData.timePeriod as 'Morning' | 'Evening')

      setFormData(prev => ({
        ...prev,
        vehiclePlate: value,
        timePeriod: periodStillValid ? prev.timePeriod : 'Both',
        driverUserId: matchingDriver ? String(matchingDriver.id) : '',
        assistantUserId: matchingAssistant ? String(matchingAssistant.id) : '',
      }))
      return
    }
    setFormData(prev => ({ ...prev, [name]: value }))
  }

  const handlePresetChange = (preset: 'manual' | 'term') => {
    setSelectedPreset(preset)
    if (preset === 'term' && academicYears.length > 0) {
      const activeYear = academicYears.find(y => y.status === 'Active') || academicYears[0]
      if (activeYear) {
        setFormData(prev => ({
          ...prev,
          effectiveFrom: activeYear.start_date,
          effectiveTo: activeYear.end_date
        }))
      }
    }
  }

  const handleAcademicYearChange = (yearId: string) => {
    const selectedYear = academicYears.find(y => y.id === Number(yearId))
    if (selectedYear) {
      setFormData(prev => ({
        ...prev,
        effectiveFrom: selectedYear.start_date,
        effectiveTo: selectedYear.end_date
      }))
    }
  }

  /**
   * Periods already taken by the selected vehicle (excluding the one being edited).
   * Used to filter/disable options in the Time Period dropdown.
   */
  const occupiedPeriodsForSelectedVehicle = useMemo(() => {
    if (!formData.vehiclePlate) return new Set<'Morning' | 'Evening'>()
    const excludeId = modalMode === 'edit' ? selectedAssignment?.id ?? null : null
    return getOccupiedPeriods(assignments, formData.vehiclePlate, excludeId)
  }, [assignments, formData.vehiclePlate, modalMode, selectedAssignment])

  /**
   * Which period options are valid given the vehicle's existing bookings.
   * - "Morning" disabled if Morning already taken
   * - "Evening" disabled if Evening already taken
   * - "Both" disabled if either period is taken (or if the other is taken, since Both needs both free)
   */
  const periodOptionAvailability = useMemo(() => {
    const morningTaken = occupiedPeriodsForSelectedVehicle.has('Morning')
    const eveningTaken = occupiedPeriodsForSelectedVehicle.has('Evening')
    return {
      Morning: !morningTaken,
      Evening: !eveningTaken,
      Both: !morningTaken && !eveningTaken,
    }
  }, [occupiedPeriodsForSelectedVehicle])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    // ---- Client-side duplicate-period guard ----
    if (formData.vehiclePlate) {
      const excludeId = modalMode === 'edit' ? selectedAssignment?.id ?? null : null
      const occupied = getOccupiedPeriods(assignments, formData.vehiclePlate, excludeId)
      const requested = formData.timePeriod

      const conflicts: string[] = []
      if (requested === 'Both') {
        if (occupied.has('Morning')) conflicts.push('Morning')
        if (occupied.has('Evening')) conflicts.push('Evening')
      } else if (occupied.has(requested)) {
        conflicts.push(requested)
      }

      if (conflicts.length > 0) {
        setFormError(
          `This vehicle already has an active assignment for: ${conflicts.join(', ')}. ` +
          `Choose a different time period or vehicle.`
        )
        return
      }
    }
    // ---- End guard ----

    setIsSubmitting(true)

    try {
      const payload = {
        vehiclePlate: formData.vehiclePlate,
        routeId: Number(formData.routeId),
        timePeriod: formData.timePeriod,
        driverUserId: formData.driverUserId ? Number(formData.driverUserId) : null,
        assistantUserId: formData.assistantUserId ? Number(formData.assistantUserId) : null,
        effectiveFrom: formData.effectiveFrom,
        effectiveTo: formData.effectiveTo || null,
        notes: formData.notes || null
      }

      if (modalMode === 'add') {
        await axiosInstance.post('/transport-manager/vehicle-assignments', payload)
      } else if (modalMode === 'edit' && selectedAssignment) {
        await axiosInstance.patch(`/transport-manager/vehicle-assignments/${selectedAssignment.id}`, payload)
      }

      await fetchData()
      handleCloseModal()
    } catch (err: unknown) {
      console.error(`Error ${modalMode} assignment:`, err)
      setFormError(getRequestErrorMessage(err, `Failed to ${modalMode} assignment.`))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async (assignment: VehicleRouteAssignment) => {
    if (!confirm(`Are you sure you want to delete this assignment?`)) return

    try {
      await axiosInstance.delete(`/transport-manager/vehicle-assignments/${assignment.id}`)
      await fetchData()
    } catch (err: unknown) {
      console.error('Error deleting assignment:', err)
      setError(getRequestErrorMessage(err, 'Failed to delete assignment.'))
    }
  }

  const getDriverName = (userId: number | null) => {
    if (!userId) return '—'
    const driver = drivers.find(d => d.id === userId)
    return driver ? `${driver.firstName} ${driver.lastName}` : '—'
  }

  const getAssistantName = (userId: number | null) => {
    if (!userId) return '—'
    const assistant = assistants.find(a => a.id === userId)
    return assistant ? `${assistant.firstName} ${assistant.lastName}` : '—'
  }

  const isStaffAvailableForVehicle = (userId: number, role: 'driver' | 'assistant') => {
    const selectedPlate = normalizePlate(formData.vehiclePlate)
    const staffMember = role === 'driver'
      ? drivers.find(member => member.id === userId)
      : assistants.find(member => member.id === userId)
    const profilePlate = normalizePlate(staffMember?.numberPlate)

    if (profilePlate && profilePlate !== selectedPlate) return false

    return !assignments.some(assignment => {
      const assignedUserId = role === 'driver' ? assignment.driverUserId : assignment.assistantUserId
      return assignedUserId === userId &&
        normalizePlate(assignment.vehiclePlate) !== selectedPlate
    })
  }

  const filteredAssignments = assignments.filter(assignment => {
    const query = searchTerm.trim().toLowerCase()
    if (!query) return true
    return [
      assignment.vehiclePlate,
      assignment.routeName,
      assignment.routeCode,
      assignment.timePeriod,
      assignment.driverName,
      assignment.assistantName,
      assignment.status,
      assignment.notes,
    ].some(value => value?.toLowerCase().includes(query))
  })

  const pageCount = Math.max(1, Math.ceil(filteredAssignments.length / LIST_PAGE_SIZE))
  const visiblePage = Math.min(currentPage, pageCount)
  const visibleAssignments = filteredAssignments.slice(
    (visiblePage - 1) * LIST_PAGE_SIZE,
    visiblePage * LIST_PAGE_SIZE
  )

  /**
   * Vehicles available in the dropdown:
   * Excluded when fully booked ("Both" OR "Morning"+"Evening"), unless it's the
   * vehicle currently being edited.
   */
  const selectableVehicles = useMemo(() => {
    const excludeId = modalMode === 'edit' ? selectedAssignment?.id ?? null : null
    const currentPlate =
      modalMode === 'edit' && selectedAssignment
        ? normalizePlate(selectedAssignment.vehiclePlate)
        : null

    return vehicles.filter(vehicle => {
      const plate = normalizePlate(vehicle.plate_number)
      const occupied = getOccupiedPeriods(assignments, plate, excludeId)
      const isCurrentAssignmentVehicle = currentPlate != null && currentPlate === plate
      return !isVehicleFullyBooked(occupied) || isCurrentAssignmentVehicle
    })
  }, [vehicles, assignments, modalMode, selectedAssignment])

  if (loading) {
    return <div className="va-loading">Loading vehicle assignments...</div>
  }

  return (
    <div className="va-container">
      <div className="va-header">
        <div className="va-header-text">
          <h1>{section?.heading || 'Vehicle Assignments'}</h1>
          <p>{section?.description || 'Assign vehicles to routes for morning and evening trips'}</p>
        </div>
        <button className="va-btn va-btn-primary" onClick={handleOpenAddModal}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="12" y1="5" x2="12" y2="19"></line>
            <line x1="5" y1="12" x2="19" y2="12"></line>
          </svg>
          Add Assignment
        </button>
      </div>

      <div className="va-controls">
        <div className="va-search">
          <label htmlFor="va-assignment-search">Search assignments:</label>
          <input
            id="va-assignment-search"
            type="search"
            value={searchTerm}
            onChange={(event) => {
              setSearchTerm(event.target.value)
              setCurrentPage(1)
            }}
            placeholder="Vehicle, route, driver, assistant..."
          />
        </div>
        <div className="va-date-picker">
          <label>Date:</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              setSelectedDate(e.target.value)
              setCurrentPage(1)
            }}
            className="va-date-input"
          />
        </div>
      </div>

      {error && <div className="va-error">{error}</div>}

      {filteredAssignments.length === 0 ? (
        <div className="va-empty">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          <h3>{assignments.length === 0 ? 'No assignments found' : 'No matching assignments'}</h3>
          <p>{assignments.length === 0 ? 'Create an assignment to get started' : 'Try a different search term'}</p>
        </div>
      ) : (
        <div className="va-grid">
          {visibleAssignments.map(assignment => (
            <div key={assignment.id} className="va-card">
              <div className="va-card-header">
                <div className="va-vehicle-info">
                  <span className="va-plate">{assignment.vehiclePlate}</span>
                  <span className="va-route">{assignment.routeName || 'Unspecified route'}</span>
                  <span className="va-route-code">
                    {assignment.routeCode || `Route ${assignment.routeId}`}
                  </span>
                </div>
                <span className={`va-period va-period--${assignment.timePeriod.toLowerCase()}`}>
                  {assignment.timePeriod}
                </span>
              </div>

              <div className="va-card-body">
                <div className="va-staff-info">
                  <div className="va-staff-item">
                    <span className="va-staff-label">Driver:</span>
                    <span className="va-staff-value">{getDriverName(assignment.driverUserId)}</span>
                  </div>
                  <div className="va-staff-item">
                    <span className="va-staff-label">Assistant:</span>
                    <span className="va-staff-value">{getAssistantName(assignment.assistantUserId)}</span>
                  </div>
                </div>

                <div className="va-dates">
                  <span className="va-date-label">Effective:</span>
                  <span className="va-date-value">
                    {assignment.effectiveFrom} {assignment.effectiveTo ? `- ${assignment.effectiveTo}` : '– Present'}
                  </span>
                </div>
              </div>

              <div className="va-card-actions">
                <button className="va-btn va-btn-secondary" onClick={() => handleOpenEditModal(assignment)}>
                  Edit
                </button>
                <button className="va-btn va-btn-danger" onClick={() => handleDelete(assignment)}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <ListPagination
        page={visiblePage}
        totalItems={filteredAssignments.length}
        onPageChange={setCurrentPage}
        itemLabel="assignments"
      />

      {isModalOpen && (
        createPortal(<div className="va-modal-overlay" onClick={handleCloseModal}>
          <div className="va-modal" onClick={(e) => e.stopPropagation()}>
            <div className="va-modal-header">
              <h2>{modalMode === 'add' ? 'Add Assignment' : 'Edit Assignment'}</h2>
              <button className="va-modal-close" onClick={handleCloseModal}>×</button>
            </div>

            <form className="va-modal-body" onSubmit={handleSubmit}>
              {formError && <div className="va-error">{formError}</div>}

              <div className="va-form-group">
                <label>Duration Preset</label>
                <div className="va-preset-buttons">
                  <button
                    type="button"
                    className={`va-preset-btn ${selectedPreset === 'manual' ? 'va-preset-btn--active' : ''}`}
                    onClick={() => handlePresetChange('manual')}
                  >
                    Manual Date Range
                  </button>
                  <button
                    type="button"
                    className={`va-preset-btn ${selectedPreset === 'term' ? 'va-preset-btn--active' : ''}`}
                    onClick={() => handlePresetChange('term')}
                  >
                    Academic Term
                  </button>
                </div>
              </div>

              {selectedPreset === 'term' && academicYears.length > 0 && (
                <div className="va-form-group">
                  <label>Academic Year</label>
                  <select
                    value={academicYears.find(year =>
                      year.start_date === formData.effectiveFrom && year.end_date === formData.effectiveTo
                    )?.id.toString() || ''}
                    onChange={(e) => handleAcademicYearChange(e.target.value)}
                    className="va-form-input"
                  >
                    {academicYears.map(year => (
                      <option key={year.id} value={year.id}>
                        {year.name} ({year.start_date} to {year.end_date})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="va-form-group">
                <label>Vehicle *</label>
                <select
                  name="vehiclePlate"
                  value={formData.vehiclePlate}
                  onChange={handleInputChange}
                  required
                  className="va-form-input"
                >
                  <option value="">Select vehicle</option>
                  {selectableVehicles.map(v => (
                    <option key={v.plate_number} value={v.plate_number}>
                      {v.plate_number}{v.model ? ` - ${v.model}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="va-form-group">
                <label>Route *</label>
                <select
                  name="routeId"
                  value={formData.routeId}
                  onChange={handleInputChange}
                  required
                  className="va-form-input"
                >
                  <option value="">Select route</option>
                  {routes.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.route_name} ({r.route_id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="va-form-group">
                <label>Time Period *</label>
                <select
                  name="timePeriod"
                  value={formData.timePeriod}
                  onChange={handleInputChange}
                  required
                  className="va-form-input"
                >
                  <option value="Morning" disabled={!periodOptionAvailability.Morning}>
                    Morning Only{!periodOptionAvailability.Morning ? ' (already assigned)' : ''}
                  </option>
                  <option value="Evening" disabled={!periodOptionAvailability.Evening}>
                    Evening Only{!periodOptionAvailability.Evening ? ' (already assigned)' : ''}
                  </option>
                  <option value="Both" disabled={!periodOptionAvailability.Both}>
                    Both Morning & Evening{!periodOptionAvailability.Both ? ' (partially assigned)' : ''}
                  </option>
                </select>
                {formData.vehiclePlate && isVehicleFullyBooked(occupiedPeriodsForSelectedVehicle) && (
                  <small className="va-form-hint">
                    This vehicle already has active coverage for both periods.
                  </small>
                )}
              </div>

              <div className="va-form-group">
                <label>Driver</label>
                <select
                  name="driverUserId"
                  value={formData.driverUserId}
                  onChange={handleInputChange}
                  className="va-form-input"
                >
                  <option value="">No driver assigned</option>
                  {drivers.filter(d => isStaffAvailableForVehicle(d.id, 'driver')).map(d => (
                    <option key={d.id} value={d.id}>
                      {d.firstName} {d.lastName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="va-form-group">
                <label>Bus Assistant</label>
                <select
                  name="assistantUserId"
                  value={formData.assistantUserId}
                  onChange={handleInputChange}
                  className="va-form-input"
                >
                  <option value="">No assistant assigned</option>
                  {assistants.filter(a => isStaffAvailableForVehicle(a.id, 'assistant')).map(a => (
                    <option key={a.id} value={a.id}>
                      {a.firstName} {a.lastName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="va-form-group">
                <label>Effective From *</label>
                <input
                  type="date"
                  name="effectiveFrom"
                  value={formData.effectiveFrom}
                  onChange={handleInputChange}
                  required
                  className="va-form-input"
                />
              </div>

              <div className="va-form-group">
                <label>Effective To</label>
                <input
                  type="date"
                  name="effectiveTo"
                  value={formData.effectiveTo}
                  onChange={handleInputChange}
                  className="va-form-input"
                />
                <small className="va-form-hint">Leave empty for ongoing assignment</small>
              </div>

              <div className="va-form-group">
                <label>Notes</label>
                <textarea
                  name="notes"
                  value={formData.notes}
                  onChange={handleInputChange}
                  className="va-form-input va-form-textarea"
                  rows={3}
                  placeholder="Optional notes..."
                />
              </div>

              <div className="va-modal-footer">
                <button type="button" className="va-btn va-btn-secondary" onClick={handleCloseModal}>
                  Cancel
                </button>
                <button type="submit" className="va-btn va-btn-primary" disabled={isSubmitting}>
                  {isSubmitting ? 'Saving...' : modalMode === 'add' ? 'Create Assignment' : 'Update Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>, document.body)
      )}
    </div>
  )
}

export default VehicleAssignments