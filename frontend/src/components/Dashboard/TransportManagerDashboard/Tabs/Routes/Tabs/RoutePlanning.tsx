import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import ReactDOM from 'react-dom';
import axios from 'axios';
import { API_BASE_URL } from '../../../../../../lib/api';
import { formatDateInAppTimeZone } from '../../../../../../utils/dateTime';
import type { RoleSection } from '../../../../dashboard.types';
import ListPagination, { LIST_PAGE_SIZE } from '../../../../shared/ListPagination';
import './RoutePlanning.css';

// ─── Types ────────────────────────────────────────────────────────────────────

type RouteStatus = 'Active' | 'Inactive' | 'Draft';
type ModalType =
  | 'create'
  | 'bulkCreate'
  | 'view'
  | 'edit'
  | 'assign'
  | 'deactivate'
  | 'delete'
  | null;

interface Route {
  id: number;
  routeId: string;
  routeName: string;
  description: string;
  vehiclePlate: string;
  vehicleModel: string;
  vehicleType?: string;
  vehicleCapacity?: number;
  assignedDriver: string;
  assignedAssistant: string;
  totalStops: number;
  status: RouteStatus;
  createdAt: string;
  updatedAt: string;
}

interface RouteFormData {
  routeName: string;
  description: string;
  vehiclePlate: string;
  assignedDriver: string;
  assignedAssistant: string;
  status: RouteStatus | '';
}

interface AssignFormData {
  assignedDriver: string;
  assignedAssistant: string;
}

type FormErrors = Partial<Record<keyof RouteFormData, string>>;

interface RoutePlanningProps {
  section: RoleSection;
}

interface VehicleDetail {
  id: number;
  plate_number: string;
  model?: string;
  type?: 'School Bus' | 'Mini Van' | 'Coaster';
  year?: number;
  capacity?: number;
  color?: string;
  fuelType?: 'Diesel' | 'Petrol' | 'Electric';
  status: 'Active' | 'Maintenance' | 'Inactive';
  assignedDriver?: string;
  assignedAssistant?: string;
  assignedRoute?: string;
  lastService?: string;
  mileage?: number;
}

interface RawVehicleDetail {
  id?: number;
  plate_number?: string;
  plateNumber?: string;
  model?: string;
  type?: VehicleDetail['type'];
  year?: number;
  capacity?: number;
  color?: string;
  fuelType?: VehicleDetail['fuelType'];
  status?: VehicleDetail['status'];
  assignedDriver?: string;
  assignedAssistant?: string;
  assignedRoute?: string;
  lastService?: string;
  mileage?: number;
}

interface StaffMember {
  id: number;
  firstName: string;
  lastName: string;
  role: 'Driver' | 'Bus Assistant' | 'Transport Manager';
  numberPlate?: string | null;
}

type ApiError = {
  message?: string;
  response?: { status?: number; data?: { message?: string } };
};

const isApiError = (err: unknown): err is ApiError =>
  typeof err === 'object' && err !== null;

// ─── API Setup ────────────────────────────────────────────────────────────────



const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

axiosInstance.interceptors.request.use((config) => {
  const token = localStorage.getItem('soho_auth_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

axiosInstance.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401) {
      ['soho_auth_token', 'soho_user_role', 'soho_user_number_plate',
        'soho_user_first_name', 'soho_user_last_name',
        'soho_user_profile_photo_url'].forEach(k => localStorage.removeItem(k));
    }
    return Promise.reject(error);
  }
);

const apiService = {
  getRoutes: async (): Promise<Route[]> => {
    const res = await axiosInstance.get('/routes');
    return res.data?.data?.routes || res.data || [];
  },
  createRoute: async (data: Partial<Route>): Promise<Route> => {
    const res = await axiosInstance.post('/routes', data);
    return res.data?.data?.route || res.data;
  },
  updateRoute: async (id: number, data: Partial<Route>): Promise<Route> => {
    const res = await axiosInstance.put(`/routes/${id}`, data);
    return res.data?.data?.route || res.data;
  },
  updateRouteStatus: async (id: number, status: RouteStatus): Promise<Route> => {
    const res = await axiosInstance.patch(`/routes/${id}/status`, { status });
    return res.data?.data?.route || res.data;
  },
  deleteRoute: async (id: number): Promise<void> => {
    await axiosInstance.delete(`/routes/${id}`);
  },
  getVehicleDetails: async (): Promise<VehicleDetail[]> => {
    const res = await axiosInstance.get('/vehicle-details');
    const data: RawVehicleDetail[] = Array.isArray(res.data) ? res.data : [];
    return data.map((v) => ({
      id: v.id ?? 0,
      plate_number: v.plate_number || v.plateNumber || '',
      model: v.model || '',
      type: v.type,
      year: v.year || 0,
      capacity: v.capacity || 0,
      color: v.color || '',
      fuelType: v.fuelType,
      status: v.status || 'Active',
      assignedDriver: v.assignedDriver || '',
      assignedAssistant: v.assignedAssistant || '',
      assignedRoute: v.assignedRoute || '',
      lastService: v.lastService || '',
      mileage: v.mileage || 0
    }));
  },
  getStaff: async (): Promise<StaffMember[]> => {
    const res = await axiosInstance.get('/transport-manager/staff');
    return res.data?.staff || res.data?.data?.staff || [];
  },
};



const EMPTY_FORM: RouteFormData = {
  routeName: '',
  description: '',
  vehiclePlate: '',
  assignedDriver: '',
  assignedAssistant: '',
  status: '',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmtDate = (d: string) =>
  d && d !== '—'
    ? formatDateInAppTimeZone(d, {
      day: '2-digit', month: 'short', year: 'numeric',
    })
    : '—';

const fullName = (m: StaffMember) => `${m.firstName} ${m.lastName}`;
const normalizePlate = (plate: string | null | undefined) =>
  (plate || '').replace(/\s+/g, '').toUpperCase();
const vehicleOptionLabel = (vehicle: VehicleDetail) =>
  `${vehicle.plate_number} — ${vehicle.model || 'Unknown'} (${vehicle.type || 'Unknown'}) — ${vehicle.capacity || '?'} seats`;

// ─── Main Component ───────────────────────────────────────────────────────────

const RoutePlanning: React.FC<RoutePlanningProps> = ({ section }) => {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [vehicles, setVehicles] = useState<VehicleDetail[]>([]);
  const [drivers, setDrivers] = useState<StaffMember[]>([]);
  const [assistants, setAssistants] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<RouteStatus | 'All'>('All');
  const [currentPage, setCurrentPage] = useState(1);

  const [modalType, setModalType] = useState<ModalType>(null);
  const [selectedRoute, setSelectedRoute] = useState<Route | null>(null);
  const [activeMenu, setActiveMenu] = useState<number | null>(null);

  const [form, setForm] = useState<RouteFormData>(EMPTY_FORM);
  const [bulkForms, setBulkForms] = useState<RouteFormData[]>([EMPTY_FORM]);
  const [bulkErrors, setBulkErrors] = useState<string[]>([]);
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [assignForm, setAssignForm] = useState<AssignFormData>({
    assignedDriver: '',
    assignedAssistant: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const isMounted = useRef(true);
  const fetchDone = useRef(false);

  // ─── Fetch ───────────────────────────────────────────────────────────────

  const fetchData = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const [routesData, vehiclesData, staffData] = await Promise.all([
        apiService.getRoutes(),
        apiService.getVehicleDetails(),
        apiService.getStaff(),
      ]);
      if (!isMounted.current) return;
      setRoutes(routesData.length > 0 ? routesData : []);
      setVehicles(vehiclesData.length > 0 ? vehiclesData : []);
      const driverList = staffData.filter(s => s.role === 'Driver');
      const assistantList = staffData.filter(s => s.role === 'Bus Assistant');
      setDrivers(driverList.length > 0 ? driverList : []);
      setAssistants(assistantList.length > 0 ? assistantList : []);
    } catch (err) {
      if (!isMounted.current) return;
      if (isApiError(err) && err.response?.status === 401) {
        setApiError('Session expired. Please log in again.');
      } else {
        setApiError('Failed to load data. Please try again.');
        console.error('API Error:', err);
      }
    } finally {
      if (isMounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    isMounted.current = true;
    if (!fetchDone.current) {
      fetchDone.current = true;
      fetchData();
    }
    return () => { isMounted.current = false; };
  }, [fetchData]);

  // Close action menus on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.rp-actions')) {
        setActiveMenu(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // ─── Computed ─────────────────────────────────────────────────────────────

  const stats = useMemo(() => ({
    total: routes.length,
    active: routes.filter(r => r.status === 'Active').length,
    inactive: routes.filter(r => r.status === 'Inactive').length,
    draft: routes.filter(r => r.status === 'Draft').length,
  }), [routes]);

  const filtered = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return routes.filter(r => {
      const matchQ =
        !q ||
        r.routeName.toLowerCase().includes(q) ||
        r.routeId.toLowerCase().includes(q) ||
        r.vehiclePlate.toLowerCase().includes(q) ||
        r.assignedDriver.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'All' || r.status === statusFilter;
      return matchQ && matchStatus;
    });
  }, [routes, searchTerm, statusFilter]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / LIST_PAGE_SIZE));
  const visiblePage = Math.min(currentPage, pageCount);
  const visibleRoutes = filtered.slice(
    (visiblePage - 1) * LIST_PAGE_SIZE,
    visiblePage * LIST_PAGE_SIZE
  );

  const getAvailableVehicles = (
    platesSelectedElsewhere: ReadonlySet<string> = new Set()
  ) => vehicles.filter((vehicle) => {
    const plate = normalizePlate(vehicle.plate_number);
    if (!plate) return false;

    const assignedToCurrentRoute =
      selectedRoute !== null &&
      normalizePlate(selectedRoute.vehiclePlate) === plate;
    if (vehicle.status !== 'Active' && !assignedToCurrentRoute) return false;

    const assignedToAnotherRoute = routes.some(route =>
      route.id !== selectedRoute?.id && normalizePlate(route.vehiclePlate) === plate
    );
    if (assignedToAnotherRoute && !assignedToCurrentRoute) return false;
    if (platesSelectedElsewhere.has(plate)) return false;
    return true;
  });

  const getAssignedStaffForVehicle = (plate: string) => {
    const selectedPlate = normalizePlate(plate);
    const driver = drivers.find(member => normalizePlate(member.numberPlate) === selectedPlate);
    const assistant = assistants.find(member => normalizePlate(member.numberPlate) === selectedPlate);

    return {
      assignedDriver: driver ? fullName(driver) : '',
      assignedAssistant: assistant ? fullName(assistant) : '',
    };
  };

  const handleVehicleSelection = (plate: string) => {
    setForm(current => ({
      ...current,
      vehiclePlate: plate,
      ...getAssignedStaffForVehicle(plate),
    }));
  };

  const handleBulkVehicleSelection = (index: number, plate: string) => {
    setBulkForms(rows =>
      rows.map((row, rowIndex) => rowIndex === index
        ? { ...row, vehiclePlate: plate, ...getAssignedStaffForVehicle(plate) }
        : row)
    );
    setBulkErrors([]);
  };

  // ─── Modal Helpers ────────────────────────────────────────────────────────

  const openModal = (type: ModalType, route?: Route) => {
    setSelectedRoute(route ?? null);
    setModalType(type);
    setFormErrors({});
    setSaveError(null);
    setActiveMenu(null);
    document.body.style.overflow = 'hidden';

    if (type === 'create') {
      setForm(EMPTY_FORM);
    } else if (type === 'bulkCreate') {
      setBulkForms([EMPTY_FORM]);
      setBulkErrors([]);
    } else if (type === 'edit' && route) {
      setForm({
        routeName: route.routeName,
        description: route.description,
        vehiclePlate: route.vehiclePlate,
        assignedDriver: route.assignedDriver,
        assignedAssistant: route.assignedAssistant,
        status: route.status,
      });
    } else if (type === 'assign' && route) {
      setAssignForm({
        assignedDriver: route.assignedDriver,
        assignedAssistant: route.assignedAssistant,
      });
    }
  };

  const closeModal = useCallback(() => {
    setModalType(null);
    setSelectedRoute(null);
    setFormErrors({});
    setBulkErrors([]);
    setSaveError(null);
    document.body.style.overflow = '';
  }, []);

  // ─── Form ─────────────────────────────────────────────────────────────────

  const patchForm = (field: keyof RouteFormData) => (val: string) => {
    setForm(p => ({ ...p, [field]: val }));
    if (formErrors[field]) setFormErrors(p => ({ ...p, [field]: undefined }));
  };

  const validateForm = (): boolean => {
    const e: FormErrors = {};
    if (!form.routeName.trim()) e.routeName = 'Route name is required';
    if (!form.status) e.status = 'Status is required';
    setFormErrors(e);
    return Object.keys(e).length === 0;
  };

  const patchBulkForm = (index: number, field: keyof RouteFormData, value: string) => {
    setBulkForms(rows =>
      rows.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value } : row)
    );
    setBulkErrors([]);
  };

  const buildRoutePayload = (routeForm: RouteFormData): Partial<Route> => {
    const vehicle = vehicles.find(v => v.plate_number === routeForm.vehiclePlate);
    return {
      routeName: routeForm.routeName.trim(),
      description: routeForm.description.trim(),
      vehiclePlate: routeForm.vehiclePlate,
      vehicleModel: vehicle?.model || '',
      vehicleType: vehicle?.type || '',
      vehicleCapacity: vehicle?.capacity || 0,
      assignedDriver: routeForm.assignedDriver,
      assignedAssistant: routeForm.assignedAssistant,
      status: routeForm.status as RouteStatus,
      totalStops: 0,
    };
  };

  // ─── Submit Handlers ──────────────────────────────────────────────────────

  const handleCreate = async () => {
    if (!validateForm()) return;
    setSubmitting(true);
    try {
      const payload = buildRoutePayload(form);
      const created = await apiService.createRoute(payload);
      setRoutes(p => [created, ...p]);
      closeModal();
    } catch (err) {
      const message = isApiError(err) ? err.response?.data?.message || err.message : null;
      setSaveError(message || 'Failed to create route. The change was not saved.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkCreate = async () => {
    const entries = bulkForms
      .map((routeForm, index) => ({ routeForm, index }))
      .filter(({ routeForm }) => Object.values(routeForm).some(value => value.trim()));

    if (entries.length === 0) {
      setBulkErrors(['Enter at least one route.']);
      return;
    }

    const invalidEntries = entries.filter(
      ({ routeForm }) => !routeForm.routeName.trim() || !routeForm.status
    );
    if (invalidEntries.length > 0) {
      setBulkErrors(invalidEntries.map(({ routeForm, index }) =>
        `Route ${index + 1}: ${!routeForm.routeName.trim() ? 'name is required' : 'status is required'}.`
      ));
      return;
    }

    setSubmitting(true);
    setBulkErrors([]);
    const createdRoutes: Route[] = [];
    const failedEntries: { routeForm: RouteFormData; message: string }[] = [];

    for (const { routeForm } of entries) {
      try {
        createdRoutes.push(await apiService.createRoute(buildRoutePayload(routeForm)));
      } catch (err) {
        const message = isApiError(err)
          ? err.response?.data?.message || err.message
          : null;
        failedEntries.push({
          routeForm,
          message: message || 'The route could not be saved.',
        });
      }
    }

    if (createdRoutes.length > 0) {
      setRoutes(current => [...createdRoutes.reverse(), ...current]);
    }

    if (failedEntries.length > 0) {
      setBulkForms(failedEntries.map(entry => entry.routeForm));
      setBulkErrors(failedEntries.map(({ routeForm, message }) =>
        `${routeForm.routeName.trim() || 'Route'}: ${message}`
      ));
      setSubmitting(false);
      return;
    }

    setSubmitting(false);
    closeModal();
  };

  const handleEdit = async () => {
    if (!validateForm() || !selectedRoute) return;
    setSubmitting(true);
    try {
      const payload: Partial<Route> = {
        routeName: form.routeName.trim(),
        description: form.description.trim(),
        vehiclePlate: form.vehiclePlate,
        vehicleModel: vehicles.find(v => v.plate_number === form.vehiclePlate)?.model || selectedRoute.vehicleModel,
        vehicleType: vehicles.find(v => v.plate_number === form.vehiclePlate)?.type || selectedRoute.vehicleType,
        assignedDriver: form.assignedDriver,
        assignedAssistant: form.assignedAssistant,
        status: form.status as RouteStatus,
      };
      const updated = await apiService.updateRoute(selectedRoute.id, payload);
      setRoutes(p => p.map(r => r.id === selectedRoute.id ? updated : r));
      closeModal();
    } catch (err) {
      const message = isApiError(err) ? err.response?.data?.message || err.message : null;
      setSaveError(message || 'Failed to update route. The change was not saved.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssign = async () => {
    if (!selectedRoute) return;
    setSubmitting(true);
    try {
      const payload = {
        assignedDriver: assignForm.assignedDriver,
        assignedAssistant: assignForm.assignedAssistant,
      };
      await apiService.updateRoute(selectedRoute.id, payload);
      setRoutes(p =>
        p.map(r =>
          r.id === selectedRoute.id
            ? { ...r, ...payload, updatedAt: new Date().toISOString() }
            : r
        )
      );
      closeModal();
    } catch (err) {
      console.error('Failed to assign staff:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeactivate = async () => {
    if (!selectedRoute) return;
    setSubmitting(true);
    try {
      await apiService.updateRouteStatus(selectedRoute.id, 'Inactive');
      setRoutes(p =>
        p.map(r =>
          r.id === selectedRoute.id
            ? { ...r, status: 'Inactive', updatedAt: new Date().toISOString() }
            : r
        )
      );
      closeModal();
    } catch (err) {
      console.error('Failed to deactivate route:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedRoute) return;
    setSubmitting(true);
    try {
      await apiService.deleteRoute(selectedRoute.id);
      setRoutes(p => p.filter(r => r.id !== selectedRoute.id));
      closeModal();
    } catch (err) {
      console.error('Failed to delete route:', err);
    } finally {
      setSubmitting(false);
    }
  };

  // ─── Modals ───────────────────────────────────────────────────────────────

  const renderCreateEditModal = (mode: 'create' | 'edit') => {
    const title = mode === 'create' ? 'Create Route' : 'Edit Route';
    const routeVehicles = getAvailableVehicles();
    const routeVehicleValueMap = routeVehicles.reduce<Record<string, string>>((acc, vehicle) => {
      acc[vehicleOptionLabel(vehicle)] = vehicle.plate_number;
      return acc;
    }, {});
    const subtitle =
      mode === 'create'
        ? 'Add a new transport route to the system'
        : `Editing — ${selectedRoute?.routeId} · ${selectedRoute?.routeName}`;

    return ReactDOM.createPortal(
      <div className="rp-overlay" role="dialog" aria-modal="true" onClick={closeModal}>
        <div className="rp-modal rp-modal--lg" onClick={e => e.stopPropagation()}>
          <ModalHeader title={title} sub={subtitle} onClose={closeModal} />
          <div className="rp-modal-body">
            {saveError && (
              <div className="rp-error-banner" role="alert">
                {saveError}
              </div>
            )}
            <div className="rp-form-grid">
              <RPInput
                label="Route Name"
                value={form.routeName}
                onChange={patchForm('routeName')}
                placeholder="e.g. Route 1 — Westlands"
                error={formErrors.routeName}
                required
              />
              <RPSelect
                label="Status"
                value={form.status}
                onChange={patchForm('status')}
                options={['Active', 'Inactive', 'Draft']}
                error={formErrors.status}
                required
              />
              <div className="rp-form-field rp-form-field--full">
                <label className="rp-form-label">Description</label>
                <textarea
                  className="rp-form-textarea"
                  rows={3}
                  placeholder="Brief description of this route's coverage area…"
                  value={form.description}
                  onChange={e => patchForm('description')(e.target.value)}
                />
              </div>
              <RPSelect
                label="Assigned Vehicle"
                value={form.vehiclePlate}
                onChange={handleVehicleSelection}
                options={routeVehicles.map(vehicleOptionLabel)}
                valueMap={routeVehicleValueMap}
              />
              <p className="rp-form-hint rp-form-field--full">
                Vehicles already assigned to another route are unavailable. Selecting a vehicle fills in staff assigned to its number plate.
              </p>
              <RPSelect
                label="Assigned Driver"
                value={form.assignedDriver}
                onChange={patchForm('assignedDriver')}
                options={drivers.map(fullName)}
              />
              <RPSelect
                label="Bus Assistant"
                value={form.assignedAssistant}
                onChange={patchForm('assignedAssistant')}
                options={assistants.map(fullName)}
              />
            </div>
          </div>
          <div className="rp-modal-footer">
            <button className="rp-btn rp-btn--ghost" onClick={closeModal}>
              Cancel
            </button>
            <button
              className="rp-btn rp-btn--primary"
              onClick={mode === 'create' ? handleCreate : handleEdit}
              disabled={submitting}
            >
              {submitting
                ? 'Saving…'
                : mode === 'create'
                  ? 'Create Route'
                  : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  const renderBulkCreateModal = () => {
    const populatedCount = bulkForms.filter(routeForm =>
      Object.values(routeForm).some(value => value.trim())
    ).length;

    return ReactDOM.createPortal(
      <div className="rp-overlay" role="dialog" aria-modal="true" onClick={() => { if (!submitting) closeModal(); }}>
        <div className="rp-modal rp-modal--lg" onClick={e => e.stopPropagation()}>
          <ModalHeader
            title="Bulk Add Routes"
            sub="Add up to three routes. Each route is saved separately."
            onClose={() => { if (!submitting) closeModal(); }}
          />
          <div className="rp-modal-body">
            {bulkErrors.length > 0 && (
              <div className="rp-error-banner" role="alert">
                <ul className="rp-bulk-errors">
                  {bulkErrors.map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}
                </ul>
              </div>
            )}
            <p className="rp-form-hint">
              Vehicles already assigned to another route are unavailable. Selecting a vehicle fills in staff assigned to its number plate.
            </p>
            <fieldset className="rp-bulk-list" disabled={submitting}>
              {bulkForms.map((bulkForm, index) => {
                const platesSelectedElsewhere = new Set(
                  bulkForms
                    .filter((_, rowIndex) => rowIndex !== index)
                    .map(row => normalizePlate(row.vehiclePlate))
                    .filter(Boolean)
                );
                const availableVehicles = getAvailableVehicles(
                  platesSelectedElsewhere
                );
                const vehicleValueMap = availableVehicles.reduce<Record<string, string>>((acc, vehicle) => {
                  acc[vehicleOptionLabel(vehicle)] = vehicle.plate_number;
                  return acc;
                }, {});

                return (
                  <section className="rp-bulk-card" key={`bulk-route-${index}`}>
                    <div className="rp-bulk-card-header">
                      <strong>Route {index + 1}</strong>
                      {bulkForms.length > 1 && (
                        <button
                          type="button"
                          className="rp-btn rp-btn--ghost rp-bulk-remove"
                          onClick={() => {
                            setBulkForms(rows => rows.filter((_, rowIndex) => rowIndex !== index));
                            setBulkErrors([]);
                          }}
                          disabled={submitting}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <div className="rp-form-grid">
                      <RPInput
                        label="Route Name"
                        value={bulkForm.routeName}
                        onChange={value => patchBulkForm(index, 'routeName', value)}
                        placeholder="e.g. Route 1 — Westlands"
                        required
                      />
                      <RPSelect
                        label="Status"
                        value={bulkForm.status}
                        onChange={value => patchBulkForm(index, 'status', value)}
                        options={['Active', 'Inactive', 'Draft']}
                        required
                      />
                      <div className="rp-form-field rp-form-field--full">
                        <label className="rp-form-label">Description</label>
                        <textarea
                          className="rp-form-textarea"
                          rows={2}
                          value={bulkForm.description}
                          onChange={event => patchBulkForm(index, 'description', event.target.value)}
                          placeholder="Brief route coverage area"
                        />
                      </div>
                      <RPSelect
                        label="Assigned Vehicle"
                        value={bulkForm.vehiclePlate}
                        onChange={value => handleBulkVehicleSelection(index, value)}
                        options={availableVehicles.map(vehicleOptionLabel)}
                        valueMap={vehicleValueMap}
                      />
                      <RPSelect
                        label="Assigned Driver"
                        value={bulkForm.assignedDriver}
                        onChange={value => patchBulkForm(index, 'assignedDriver', value)}
                        options={drivers.map(fullName)}
                      />
                      <RPSelect
                        label="Bus Assistant"
                        value={bulkForm.assignedAssistant}
                        onChange={value => patchBulkForm(index, 'assignedAssistant', value)}
                        options={assistants.map(fullName)}
                      />
                    </div>
                  </section>
                );
              })}
            </fieldset>
            <div className="rp-bulk-controls">
              <button
                type="button"
                className="rp-btn rp-btn--secondary"
                onClick={() => {
                  setBulkForms(rows => rows.length < 3 ? [...rows, EMPTY_FORM] : rows);
                  setBulkErrors([]);
                }}
                disabled={submitting || bulkForms.length >= 3}
              >
                Add another route
              </button>
              <span>{bulkForms.length} / 3 routes</span>
            </div>
          </div>
          <div className="rp-modal-footer">
            <button className="rp-btn rp-btn--ghost" onClick={closeModal} disabled={submitting}>
              Cancel
            </button>
            <button
              className="rp-btn rp-btn--primary"
              onClick={handleBulkCreate}
              disabled={submitting}
            >
              {submitting ? 'Saving…' : `Create ${populatedCount} Route${populatedCount === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  const renderViewModal = () => {
    if (!selectedRoute) return null;
    const r = selectedRoute;
    return ReactDOM.createPortal(
      <div className="rp-overlay" role="dialog" aria-modal="true" onClick={closeModal}>
        <div className="rp-modal rp-modal--md" onClick={e => e.stopPropagation()}>
          <ModalHeader
            title={r.routeName}
            sub={`${r.routeId} · Last updated ${fmtDate(r.updatedAt)}`}
            onClose={() => { if (!submitting) closeModal(); }}
            badge={<StatusBadge status={r.status} />}
          />
          <div className="rp-modal-body">
            <section className="rp-detail-section">
              <h3 className="rp-detail-section-title">Route Details</h3>
              <div className="rp-detail-grid">
                <DetailItem label="Route ID" value={r.routeId} />
                <DetailItem label="Status" value={r.status} />
                <DetailItem label="Total Stops" value={String(r.totalStops)} />
                <DetailItem label="Created" value={fmtDate(r.createdAt)} />
                <DetailItem label="Description" value={r.description || '—'} span />
              </div>
            </section>

            <section className="rp-detail-section">
              <h3 className="rp-detail-section-title">Vehicle</h3>
              <div className="rp-detail-grid">
                <DetailItem label="Plate Number" value={r.vehiclePlate || '—'} />
                <DetailItem label="Model" value={r.vehicleModel || '—'} />
                <DetailItem label="Type" value={r.vehicleType || '—'} />
                <DetailItem label="Capacity" value={r.vehicleCapacity ? `${r.vehicleCapacity} seats` : '—'} />
              </div>
            </section>

            <section className="rp-detail-section">
              <h3 className="rp-detail-section-title">Staff Assignments</h3>
              <div className="rp-detail-grid">
                <DetailItem label="Driver" value={r.assignedDriver || '—'} />
                <DetailItem label="Bus Assistant" value={r.assignedAssistant || '—'} />
              </div>
            </section>
          </div>
          <div className="rp-modal-footer rp-modal-footer--detail">
            <button className="rp-btn rp-btn--ghost" onClick={closeModal}>
              Close
            </button>
            <div className="rp-modal-footer-actions">
              <button
                className="rp-btn rp-btn--secondary"
                onClick={() => openModal('assign', r)}
              >
                Assign Staff
              </button>
              <button
                className="rp-btn rp-btn--primary"
                onClick={() => openModal('edit', r)}
              >
                Edit Route
              </button>
            </div>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  const renderAssignModal = () => {
    if (!selectedRoute) return null;
    const r = selectedRoute;
    return ReactDOM.createPortal(
      <div className="rp-overlay" role="dialog" aria-modal="true" onClick={closeModal}>
        <div className="rp-modal rp-modal--sm" onClick={e => e.stopPropagation()}>
          <ModalHeader
            title="Assign Staff"
            sub={`${r.routeId} · ${r.routeName}`}
            onClose={closeModal}
          />
          <div className="rp-modal-body">
            {(r.assignedDriver || r.assignedAssistant) && (
              <div className="rp-assign-current">
                <p className="rp-assign-current-label">Currently Assigned</p>
                {r.assignedDriver && (
                  <div className="rp-assign-current-row">
                    <span className="rp-assign-current-role">Driver</span>
                    <span className="rp-assign-current-name">{r.assignedDriver}</span>
                  </div>
                )}
                {r.assignedAssistant && (
                  <div className="rp-assign-current-row">
                    <span className="rp-assign-current-role">Assistant</span>
                    <span className="rp-assign-current-name">{r.assignedAssistant}</span>
                  </div>
                )}
              </div>
            )}
            <RPSelect
              label="Driver"
              value={assignForm.assignedDriver}
              onChange={v => setAssignForm(p => ({ ...p, assignedDriver: v }))}
              options={['— Unassigned —', ...drivers.map(fullName)]}
            />
            <div style={{ marginTop: 16 }}>
              <RPSelect
                label="Bus Assistant"
                value={assignForm.assignedAssistant}
                onChange={v => setAssignForm(p => ({ ...p, assignedAssistant: v }))}
                options={['— Unassigned —', ...assistants.map(fullName)]}
              />
            </div>
          </div>
          <div className="rp-modal-footer">
            <button className="rp-btn rp-btn--ghost" onClick={closeModal}>
              Cancel
            </button>
            <button
              className="rp-btn rp-btn--primary"
              onClick={handleAssign}
              disabled={submitting}
            >
              {submitting ? 'Saving…' : 'Save Assignment'}
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  const renderConfirmModal = (mode: 'deactivate' | 'delete') => {
    if (!selectedRoute) return null;
    const isDelete = mode === 'delete';
    return ReactDOM.createPortal(
      <div className="rp-overlay" role="dialog" aria-modal="true" onClick={closeModal}>
        <div className="rp-modal rp-modal--xs" onClick={e => e.stopPropagation()}>
          <ModalHeader
            title={isDelete ? 'Delete Route' : 'Deactivate Route'}
            sub={`${selectedRoute.routeId} · ${selectedRoute.routeName}`}
            onClose={closeModal}
          />
          <div className="rp-modal-body">
            <p className="rp-confirm-text">
              {isDelete
                ? `Are you sure you want to permanently delete ${selectedRoute.routeName}? This action cannot be undone and will remove all associated stop assignments.`
                : `Are you sure you want to deactivate ${selectedRoute.routeName}? It will be removed from active scheduling until reactivated.`}
            </p>
          </div>
          <div className="rp-modal-footer">
            <button className="rp-btn rp-btn--ghost" onClick={closeModal}>
              Cancel
            </button>
            <button
              className={`rp-btn ${isDelete ? 'rp-btn--danger' : 'rp-btn--warning'}`}
              onClick={isDelete ? handleDelete : handleDeactivate}
              disabled={submitting}
            >
              {submitting
                ? 'Processing…'
                : isDelete
                  ? 'Delete Route'
                  : 'Deactivate'}
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="rp-page">

      {/* Page Header */}
      <div className="rp-page-header">
        <div>
          <h1 className="rp-page-title">{section.heading}</h1>
          <p className="rp-page-sub">{section.description}</p>
        </div>
        <div className="rp-page-header-actions">
          <button className="rp-btn rp-btn--secondary" onClick={() => openModal('bulkCreate')}>
            Bulk Add Routes (max 3)
          </button>
          <button className="rp-btn rp-btn--primary" onClick={() => openModal('create')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Create Route
          </button>
        </div>
      </div>

      {/* API Error Banner */}
      {apiError && (
        <div className="rp-error-banner">
          {apiError}
          <button onClick={() => setApiError(null)} className="rp-error-dismiss">✕</button>
        </div>
      )}

      {/* Stats */}
      <div className="rp-stats-grid">
        <StatCard label="Total Routes" value={stats.total} />
        <StatCard label="Active" value={stats.active} variant="active" />
        <StatCard label="Inactive" value={stats.inactive} variant="inactive" />
        <StatCard label="Draft" value={stats.draft} variant="draft" />
      </div>

      {/* Toolbar */}
      <div className="rp-toolbar">
        <div className="rp-search-wrap">
          <SearchIcon />
          <input
            className="rp-search"
            placeholder="Search by route name, vehicle or driver…"
            value={searchTerm}
            onChange={e => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
          />
          {searchTerm && (
            <button
              className="rp-search-clear"
              onClick={() => {
                setSearchTerm('');
                setCurrentPage(1);
              }}
              aria-label="Clear search"
            >
              <CloseIcon />
            </button>
          )}
        </div>
        <select
          className="rp-filter-select"
          value={statusFilter}
          onChange={e => {
            setStatusFilter(e.target.value as RouteStatus | 'All');
            setCurrentPage(1);
          }}
        >
          <option value="All">All Status</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
          <option value="Draft">Draft</option>
        </select>
      </div>

      {/* Table */}
      <div className="rp-table-wrap">
        {loading ? (
          <div className="rp-loading">Loading routes…</div>
        ) : filtered.length === 0 ? (
          <EmptyState />
        ) : (
          <table className="rp-table">
            <thead>
              <tr>
                <th>Route ID</th>
                <th>Route Name</th>
                <th>Vehicle</th>
                <th>Driver</th>
                <th>Assistant</th>
                <th>Stops</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleRoutes.map(route => (
                <tr key={route.id}>
                  <td>
                    <span className="rp-id-badge">{route.routeId}</span>
                  </td>
                  <td>
                    <div className="rp-route-cell">
                      <span className="rp-route-name">{route.routeName}</span>
                      {route.description && (
                        <span className="rp-route-desc">{route.description}</span>
                      )}
                    </div>
                  </td>
                  <td>
                    {route.vehiclePlate ? (
                      <div className="rp-vehicle-cell">
                        <span className="rp-plate">{route.vehiclePlate}</span>
                        <div className="rp-vehicle-details">
                          {route.vehicleModel && <span className="rp-sub">{route.vehicleModel}</span>}
                          {route.vehicleType && <span className="rp-sub">{route.vehicleType}</span>}
                          {route.vehicleCapacity && <span className="rp-sub">{route.vehicleCapacity} seats</span>}
                        </div>
                      </div>
                    ) : (
                      <span className="rp-unassigned">—</span>
                    )}
                  </td>
                  <td>
                    {route.assignedDriver || (
                      <span className="rp-unassigned">Unassigned</span>
                    )}
                  </td>
                  <td>
                    {route.assignedAssistant || (
                      <span className="rp-unassigned">Unassigned</span>
                    )}
                  </td>
                  <td>
                    <span className="rp-stops-count">{route.totalStops}</span>
                  </td>
                  <td>
                    <StatusBadge status={route.status} />
                  </td>
                  <td>
                    <div className="rp-actions">
                      <button
                        className="rp-action-trigger"
                        aria-label="Row actions"
                        onClick={() =>
                          setActiveMenu(activeMenu === route.id ? null : route.id)
                        }
                      >
                        <DotsIcon />
                      </button>
                      {activeMenu === route.id && (
                        <div className="rp-action-menu">
                          <button onClick={() => openModal('view', route)}>
                            View Details
                          </button>
                          <button onClick={() => openModal('edit', route)}>
                            Edit Route
                          </button>
                          <button onClick={() => openModal('assign', route)}>
                            Assign Staff
                          </button>
                          <div className="rp-menu-divider" />
                          {route.status !== 'Inactive' && (
                            <button
                              className="rp-menu-item--warning"
                              onClick={() => openModal('deactivate', route)}
                            >
                              Deactivate
                            </button>
                          )}
                          <button
                            className="rp-menu-item--danger"
                            onClick={() => openModal('delete', route)}
                          >
                            Delete Route
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Table Footer */}
      <div className="rp-table-footer">
        Showing <strong>{filtered.length === 0 ? 0 : (visiblePage - 1) * LIST_PAGE_SIZE + 1}–{Math.min(visiblePage * LIST_PAGE_SIZE, filtered.length)}</strong> of{' '}
        <strong>{filtered.length}</strong> matching routes
        <ListPagination
          page={visiblePage}
          totalItems={filtered.length}
          onPageChange={setCurrentPage}
          itemLabel="routes"
        />
      </div>

      {/* Portaled Modals */}
      {modalType === 'create' && renderCreateEditModal('create')}
      {modalType === 'bulkCreate' && renderBulkCreateModal()}
      {modalType === 'edit' && renderCreateEditModal('edit')}
      {modalType === 'view' && renderViewModal()}
      {modalType === 'assign' && renderAssignModal()}
      {modalType === 'deactivate' && renderConfirmModal('deactivate')}
      {modalType === 'delete' && renderConfirmModal('delete')}
    </div>
  );
};

// ─── Sub-components ───────────────────────────────────────────────────────────

const StatCard: React.FC<{
  label: string;
  value: number;
  variant?: 'active' | 'inactive' | 'draft';
}> = ({ label, value, variant }) => (
  <div className={`rp-stat-card${variant ? ` rp-stat-card--${variant}` : ''}`}>
    <span className="rp-stat-label">{label}</span>
    <span className="rp-stat-value">{value}</span>
  </div>
);

const StatusBadge: React.FC<{ status: RouteStatus }> = ({ status }) => (
  <span className={`rp-badge rp-badge--${status.toLowerCase()}`}>{status}</span>
);

const EmptyState: React.FC = () => (
  <div className="rp-empty">
    <p className="rp-empty-title">No routes found</p>
    <p className="rp-empty-sub">Create your first route to get started with route planning.</p>
  </div>
);

const ModalHeader: React.FC<{
  title: string;
  sub: string;
  onClose: () => void;
  badge?: React.ReactNode;
}> = ({ title, sub, onClose, badge }) => (
  <div className="rp-modal-header">
    <div>
      <h2 className="rp-modal-title">{title}</h2>
      <p className="rp-modal-sub">{sub}</p>
    </div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      {badge}
      <button className="rp-modal-close" onClick={onClose} aria-label="Close modal">
        <CloseIcon />
      </button>
    </div>
  </div>
);

const DetailItem: React.FC<{ label: string; value: string; span?: boolean }> = ({
  label, value, span,
}) => (
  <div className={`rp-detail-item${span ? ' rp-detail-item--span' : ''}`}>
    <dt className="rp-detail-label">{label}</dt>
    <dd className="rp-detail-value">{value}</dd>
  </div>
);

const RPInput: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  error?: string;
  required?: boolean;
}> = ({ label, value, onChange, type = 'text', placeholder, error, required }) => (
  <div className="rp-form-field">
    <label className="rp-form-label">
      {label}
      {required && <span className="rp-required">*</span>}
    </label>
    <input
      type={type}
      className={`rp-form-input${error ? ' rp-form-input--error' : ''}`}
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
    />
    {error && <span className="rp-form-error">{error}</span>}
  </div>
);

const RPSelect: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  error?: string;
  required?: boolean;
  valueMap?: Record<string, string>;
}> = ({ label, value, onChange, options, error, required, valueMap }) => (
  <div className="rp-form-field">
    <label className="rp-form-label">
      {label}
      {required && <span className="rp-required">*</span>}
    </label>
    <select
      className={`rp-form-select${error ? ' rp-form-input--error' : ''}`}
      value={valueMap
        ? Object.entries(valueMap).find(([, mappedValue]) => mappedValue === value)?.[0] || ''
        : value}
      onChange={e => {
        const raw = e.target.value;
        onChange(valueMap ? (valueMap[raw] ?? raw) : raw);
      }}
    >
      <option value="">Select {label}</option>
      {options.map(o => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
    {error && <span className="rp-form-error">{error}</span>}
  </div>
);

// ─── Icons ────────────────────────────────────────────────────────────────────

const SearchIcon: React.FC = () => (
  <svg
    className="rp-icon-search"
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const CloseIcon: React.FC = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const DotsIcon: React.FC = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <circle cx="5" cy="12" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="19" cy="12" r="2" />
  </svg>
);

export default RoutePlanning;
