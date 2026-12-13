import React, { useState } from 'react'
import { createPortal } from 'react-dom'
import axios from 'axios'
import { API_BASE_URL } from '../../../../../../lib/api'
import './BulkStaffRegistrationModal.css'

type StaffRole = 'Driver' | 'Bus Assistant'

interface StaffRow {
  id: number
  firstName: string
  lastName: string
  email: string
  phoneNumber: string
  numberPlate: string
  password: string
  showPassword: boolean
  error?: string
}

interface BulkStaffRegistrationModalProps {
  role: StaffRole
  numberPlates: string[]
  numberPlatesLoading: boolean
  numberPlateError: string | null
  onClose: () => void
  onCreated: () => Promise<void>
}

const createEmptyRow = (id: number): StaffRow => ({
  id,
  firstName: '',
  lastName: '',
  email: '',
  phoneNumber: '',
  numberPlate: '',
  password: '',
  showPassword: false,
})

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

const getErrorMessage = (error: unknown): string => {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.errors?.[0]?.message
      || error.response?.data?.message
      || error.message
  }
  return 'Could not create this profile. Please try again.'
}

const BulkStaffRegistrationModal: React.FC<BulkStaffRegistrationModalProps> = ({
  role,
  numberPlates,
  numberPlatesLoading,
  numberPlateError,
  onClose,
  onCreated,
}) => {
  const [rows, setRows] = useState<StaffRow[]>(() =>
    Array.from({ length: 5 }, (_, index) => createEmptyRow(index + 1))
  )
  const [nextRowId, setNextRowId] = useState(6)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [notice, setNotice] = useState('')

  const updateRow = (id: number, field: keyof StaffRow, value: string | boolean) => {
    setRows(current => current.map(row =>
      row.id === id ? { ...row, [field]: value, error: undefined } : row
    ))
  }

  const addRow = () => {
    if (rows.length >= 5) return
    setRows(current => [...current, createEmptyRow(nextRowId)])
    setNextRowId(current => current + 1)
  }

  const removeRow = (id: number) => {
    setRows(current => current.length > 1 ? current.filter(row => row.id !== id) : current)
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setNotice('')

    const normalizedEmails = rows.map(row => row.email.trim().toLowerCase())
    const normalizedPhones = rows.map(row => row.phoneNumber.trim())
    if (
      new Set(normalizedEmails).size !== normalizedEmails.length
      || new Set(normalizedPhones).size !== normalizedPhones.length
    ) {
      setNotice('Each profile must have a unique email address and phone number.')
      return
    }

    setIsSubmitting(true)
    let createdCount = 0
    const failedRows: StaffRow[] = []

    try {
      for (const row of rows) {
        try {
          await axiosInstance.post('/auth/register-staff', {
            firstName: row.firstName.trim(),
            lastName: row.lastName.trim(),
            email: row.email.trim(),
            phoneNumber: row.phoneNumber.trim(),
            numberPlate: row.numberPlate,
            password: row.password,
            role,
          })
          createdCount += 1
        } catch (error) {
          failedRows.push({ ...row, error: getErrorMessage(error) })
        }
      }

      if (createdCount > 0) await onCreated()

      if (failedRows.length === 0) {
        onClose()
        return
      }

      setRows(failedRows)
      setNotice(
        createdCount > 0
          ? `Created ${createdCount} ${role.toLowerCase()} profile${createdCount === 1 ? '' : 's'}. Please fix the remaining ${failedRows.length} row${failedRows.length === 1 ? '' : 's'} and try again.`
          : `No profiles were created. Please fix the ${failedRows.length === 1 ? 'error' : 'errors'} below and try again.`
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return createPortal(
    <div className="bulk-staff-overlay" role="dialog" aria-modal="true" aria-labelledby="bulk-staff-title">
      <div className="bulk-staff-modal">
        <div className="bulk-staff-header">
          <div>
            <h2 id="bulk-staff-title">Add Multiple {role}s</h2>
            <p>Enter up to five profiles to start. You can add or remove rows.</p>
          </div>
          <button type="button" className="bulk-staff-close" onClick={onClose} disabled={isSubmitting} aria-label="Close">
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="bulk-staff-body">
            {notice && <div className="bulk-staff-notice" role="status">{notice}</div>}
            {numberPlateError && <div className="bulk-staff-error" role="alert">{numberPlateError}</div>}
            {!numberPlatesLoading && !numberPlateError && numberPlates.length === 0 && (
              <div className="bulk-staff-error" role="status">
                No unassigned active vehicles are available for {role.toLowerCase()}s.
              </div>
            )}

            {rows.map((row, index) => (
              <fieldset className="bulk-staff-row" key={row.id} disabled={isSubmitting}>
                <legend>
                  Profile {index + 1}
                  {rows.length > 1 && (
                    <button
                      type="button"
                      className="bulk-staff-remove"
                      onClick={() => removeRow(row.id)}
                      aria-label={`Remove profile ${index + 1}`}
                    >
                      Remove
                    </button>
                  )}
                </legend>

                <div className="bulk-staff-fields">
                  <label>
                    First name
                    <input
                      value={row.firstName}
                      onChange={event => updateRow(row.id, 'firstName', event.target.value)}
                      autoComplete="given-name"
                      required
                    />
                  </label>
                  <label>
                    Last name
                    <input
                      value={row.lastName}
                      onChange={event => updateRow(row.id, 'lastName', event.target.value)}
                      autoComplete="family-name"
                      required
                    />
                  </label>
                  <label>
                    Email address
                    <input
                      type="email"
                      value={row.email}
                      onChange={event => updateRow(row.id, 'email', event.target.value)}
                      autoComplete="email"
                      required
                    />
                  </label>
                  <label>
                    Phone number
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]{9,20}"
                      value={row.phoneNumber}
                      onChange={event => updateRow(row.id, 'phoneNumber', event.target.value)}
                      autoComplete="tel"
                      required
                    />
                  </label>
                  <label>
                    Vehicle number plate
                    <select
                      value={row.numberPlate}
                      onChange={event => updateRow(row.id, 'numberPlate', event.target.value)}
                      required
                      disabled={numberPlatesLoading || numberPlates.length === 0}
                    >
                      <option value="">
                        {numberPlatesLoading ? 'Loading vehicles...' : 'Select a vehicle'}
                      </option>
                      {numberPlates.map(plate => <option key={plate} value={plate}>{plate}</option>)}
                    </select>
                  </label>
                  <label>
                    Temporary password
                    <span className="bulk-staff-password">
                      <input
                        type={row.showPassword ? 'text' : 'password'}
                        value={row.password}
                        onChange={event => updateRow(row.id, 'password', event.target.value)}
                        autoComplete="new-password"
                        minLength={6}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => updateRow(row.id, 'showPassword', !row.showPassword)}
                        aria-label={row.showPassword ? 'Hide temporary password' : 'Show temporary password'}
                      >
                        {row.showPassword ? 'Hide' : 'Show'}
                      </button>
                    </span>
                  </label>
                </div>
                {row.error && <div className="bulk-staff-error" role="alert">{row.error}</div>}
              </fieldset>
            ))}

            {rows.length < 5 && (
              <button type="button" className="bulk-staff-add-row" onClick={addRow} disabled={isSubmitting}>
                + Add another profile
              </button>
            )}
          </div>

          <div className="bulk-staff-footer">
            <button type="button" className="bulk-staff-cancel" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </button>
            <button
              type="submit"
              className="bulk-staff-submit"
              disabled={isSubmitting || numberPlatesLoading || numberPlates.length === 0}
            >
              {isSubmitting ? 'Creating profiles...' : `Create ${rows.length} ${role}${rows.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}

export default BulkStaffRegistrationModal
