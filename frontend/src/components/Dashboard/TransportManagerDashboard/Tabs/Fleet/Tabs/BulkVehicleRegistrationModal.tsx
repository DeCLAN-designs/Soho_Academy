import React, { useState } from 'react'
import { createPortal } from 'react-dom'
import axios from 'axios'
import './BulkVehicleRegistrationModal.css'

type VehicleType = 'School Bus' | 'Mini Van' | 'Coaster'
type FuelType = 'Diesel' | 'Petrol' | 'Electric'
type VehicleStatus = 'Active' | 'Maintenance' | 'Inactive'

export interface BulkVehicleInput {
  plateNumber: string
  model: string
  type: VehicleType
  year: number
  capacity: number
  color: string
  fuelType: FuelType
  status: VehicleStatus
}

interface VehicleRow {
  id: number
  plateNumber: string
  model: string
  type: VehicleType | ''
  year: string
  capacity: string
  color: string
  fuelType: FuelType | ''
  status: VehicleStatus | ''
}

interface BulkVehicleRegistrationModalProps {
  onSubmit: (vehicles: BulkVehicleInput[]) => Promise<void>
  onCreated: () => Promise<void>
  onClose: () => void
}

const createEmptyRow = (id: number): VehicleRow => ({
  id,
  plateNumber: '',
  model: '',
  type: '',
  year: '',
  capacity: '',
  color: '',
  fuelType: '',
  status: '',
})

const getErrorMessage = (error: unknown): string => {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.message || error.message
  }
  return 'Could not register these vehicles. Please try again.'
}

const BulkVehicleRegistrationModal: React.FC<BulkVehicleRegistrationModalProps> = ({
  onSubmit,
  onCreated,
  onClose,
}) => {
  const [rows, setRows] = useState<VehicleRow[]>(() =>
    Array.from({ length: 5 }, (_, index) => createEmptyRow(index + 1))
  )
  const [nextRowId, setNextRowId] = useState(6)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const updateRow = <K extends keyof Omit<VehicleRow, 'id'>>(
    id: number,
    field: K,
    value: VehicleRow[K]
  ) => {
    setRows(current => current.map(row =>
      row.id === id ? { ...row, [field]: value } : row
    ))
    setError(null)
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
    setError(null)

    const plateNumbers = rows.map(row =>
      row.plateNumber.trim().toUpperCase().replace(/\s+/g, '')
    )
    if (new Set(plateNumbers).size !== plateNumbers.length) {
      setError('Each vehicle must have a unique plate number.')
      return
    }

    setIsSubmitting(true)
    try {
      const vehicles: BulkVehicleInput[] = rows.map(row => ({
        plateNumber: row.plateNumber.trim().toUpperCase(),
        model: row.model.trim(),
        type: row.type as VehicleType,
        year: Number(row.year),
        capacity: Number(row.capacity),
        color: row.color.trim(),
        fuelType: row.fuelType as FuelType,
        status: row.status as VehicleStatus,
      }))
      await onSubmit(vehicles)
      await onCreated()
      onClose()
    } catch (submitError) {
      setError(getErrorMessage(submitError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return createPortal(
    <div className="bulk-vehicle-overlay" role="dialog" aria-modal="true" aria-labelledby="bulk-vehicle-title">
      <div className="bulk-vehicle-modal">
        <div className="bulk-vehicle-header">
          <div>
            <h2 id="bulk-vehicle-title">Register Multiple Vehicles</h2>
            <p>Enter up to five vehicles. The whole batch saves together.</p>
          </div>
          <button type="button" className="bulk-vehicle-close" onClick={onClose} disabled={isSubmitting} aria-label="Close">
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="bulk-vehicle-body">
            {error && <div className="bulk-vehicle-error" role="alert">{error}</div>}

            {rows.map((row, index) => (
              <fieldset className="bulk-vehicle-row" key={row.id} disabled={isSubmitting}>
                <legend>
                  Vehicle {index + 1}
                  {rows.length > 1 && (
                    <button
                      type="button"
                      className="bulk-vehicle-remove"
                      onClick={() => removeRow(row.id)}
                      aria-label={`Remove vehicle ${index + 1}`}
                    >
                      Remove
                    </button>
                  )}
                </legend>

                <div className="bulk-vehicle-fields">
                  <label>
                    Plate number
                    <input
                      value={row.plateNumber}
                      onChange={event => updateRow(row.id, 'plateNumber', event.target.value)}
                      maxLength={20}
                      required
                    />
                  </label>
                  <label>
                    Vehicle model
                    <input
                      value={row.model}
                      onChange={event => updateRow(row.id, 'model', event.target.value)}
                      maxLength={255}
                      required
                    />
                  </label>
                  <label>
                    Vehicle type
                    <select
                      value={row.type}
                      onChange={event => updateRow(row.id, 'type', event.target.value as VehicleType | '')}
                      required
                    >
                      <option value="">Select type</option>
                      <option value="School Bus">School Bus</option>
                      <option value="Mini Van">Mini Van</option>
                      <option value="Coaster">Coaster</option>
                    </select>
                  </label>
                  <label>
                    Year
                    <input
                      type="number"
                      min="1990"
                      max={new Date().getFullYear() + 1}
                      step="1"
                      value={row.year}
                      onChange={event => updateRow(row.id, 'year', event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Seating capacity
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={row.capacity}
                      onChange={event => updateRow(row.id, 'capacity', event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Color
                    <input
                      value={row.color}
                      onChange={event => updateRow(row.id, 'color', event.target.value)}
                      maxLength={100}
                    />
                  </label>
                  <label>
                    Fuel type
                    <select
                      value={row.fuelType}
                      onChange={event => updateRow(row.id, 'fuelType', event.target.value as FuelType | '')}
                      required
                    >
                      <option value="">Select fuel</option>
                      <option value="Diesel">Diesel</option>
                      <option value="Petrol">Petrol</option>
                      <option value="Electric">Electric</option>
                    </select>
                  </label>
                  <label>
                    Status
                    <select
                      value={row.status}
                      onChange={event => updateRow(row.id, 'status', event.target.value as VehicleStatus | '')}
                      required
                    >
                      <option value="">Select status</option>
                      <option value="Active">Active</option>
                      <option value="Maintenance">Maintenance</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </label>
                </div>
              </fieldset>
            ))}

            {rows.length < 5 && (
              <button type="button" className="bulk-vehicle-add-row" onClick={addRow} disabled={isSubmitting}>
                + Add another vehicle
              </button>
            )}
          </div>

          <div className="bulk-vehicle-footer">
            <button type="button" className="bulk-vehicle-cancel" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </button>
            <button type="submit" className="bulk-vehicle-submit" disabled={isSubmitting}>
              {isSubmitting ? 'Registering vehicles...' : `Register ${rows.length} vehicle${rows.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}

export default BulkVehicleRegistrationModal
