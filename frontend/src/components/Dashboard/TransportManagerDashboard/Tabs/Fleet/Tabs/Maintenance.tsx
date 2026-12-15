import { useEffect, useState } from 'react'
import type { RoleSection } from '../../../../dashboard.types'
import { transportManagerApi, type TransportVehicleRecord, type VehicleMaintenanceRecord } from '../../../../../../lib/api'
import './Maintenance.css'

type MaintenanceVehicle = Pick<TransportVehicleRecord, 'plateNumber'> & Pick<VehicleMaintenanceRecord, 'model' | 'lastService' | 'mileage'>

const Maintenance = ({ section }: { section: RoleSection }) => {
    const [vehicles, setVehicles] = useState<MaintenanceVehicle[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    useEffect(() => {
        let active = true
        Promise.all([transportManagerApi.getFleetVehicles(), transportManagerApi.getVehicleDetails()])
            .then(([vehicleResponse, details]) => {
                if (!active) return
                const detailByPlate = new Map(details.map((vehicle) => [vehicle.plateNumber.trim().toUpperCase(), vehicle]))
                setVehicles(vehicleResponse.vehicles.flatMap((vehicle) => {
                    const detail = detailByPlate.get(vehicle.plateNumber.trim().toUpperCase())
                    if (detail?.status?.trim().toLowerCase() !== 'maintenance') return []
                    return [{
                        plateNumber: vehicle.plateNumber,
                        model: detail.model || 'Vehicle model unavailable',
                        lastService: detail.lastService,
                        mileage: detail.mileage,
                    }]
                }))
            })
            .catch(() => {
                if (active) setError('Unable to load vehicles currently in maintenance.')
            })
            .finally(() => {
                if (active) setLoading(false)
            })
        return () => { active = false }
    }, [])

    return (
        <section className="fleet-maintenance">
            <h3>{section.heading}</h3>
            <p>{section.description}</p>
            {loading ? <p role="status">Loading maintenance vehicles…</p> : error ? <p role="alert">{error}</p> : (
                vehicles.length ? (
                    <div className="fleet-maintenance__list">
                        {vehicles.map((vehicle) => (
                            <article className="fleet-maintenance__vehicle" key={vehicle.plateNumber}>
                                <div>
                                    <h4>{vehicle.plateNumber}</h4>
                                    <p>{vehicle.model}</p>
                                </div>
                                <span className="fleet-maintenance__status">In Maintenance</span>
                                <p>Last service: {vehicle.lastService || 'Not recorded'}</p>
                                <p>Mileage: {vehicle.mileage == null ? 'Not recorded' : `${vehicle.mileage.toLocaleString()} km`}</p>
                            </article>
                        ))}
                    </div>
                ) : <p>No vehicles are currently marked for maintenance.</p>
            )}
        </section>
    )
}

export default Maintenance
