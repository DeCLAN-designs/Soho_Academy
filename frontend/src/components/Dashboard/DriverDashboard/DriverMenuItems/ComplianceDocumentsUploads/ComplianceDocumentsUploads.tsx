import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import {
    formatDateInAppTimeZone,
    formatDateTimeInAppTimeZone,
    getTodayInAppTimeZone,
    parseApiDateTime,
} from '../../../../../utils/dateTime'
import {
    driverComplianceDocumentApi,
    type ComplianceDocumentCategoryOption,
    type ComplianceDocumentRelatedTo,
    type ComplianceDocumentType,
    type DriverComplianceDocumentRecord,
} from '../../../../../lib/api'
import { useAuth } from '../../../../../contexts/AuthContext'
import Loader from '../../../../Loader/Loader'
import ListPagination, { LIST_PAGE_SIZE } from '../../../shared/ListPagination'
import './ComplianceDocumentsUploads.css'

const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024
type ComplianceDocumentFormState = {
    relatedTo: ComplianceDocumentRelatedTo | ''
    documentType: ComplianceDocumentType | ''
    validFromDate: string
    validToDate: string
}

type StatusMessage = {
    tone: 'success' | 'error'
    message: string
} | null

type RenewalInfo = {
    tone: 'active' | 'warning' | 'expired'
    label: string
}

const formatDate = (value: string) => {
    if (!value) return '—'
    return formatDateInAppTimeZone(value)
}

const formatTimestamp = (value: string) => {
    const date = parseApiDateTime(value)

    if (Number.isNaN(date.getTime())) {
        return value
    }

    return formatDateTimeInAppTimeZone(date)
}

const buildUploadedByName = (firstName?: string, lastName?: string) => {
    const fullName = [firstName, lastName]
        .map((value) => String(value || '').trim())
        .filter(Boolean)
        .join(' ')
        .trim()

    return fullName || 'Current Driver'
}

const formatDateRange = (validFromDate: string, validToDate: string) => {
    if (!validFromDate || !validToDate) return 'Validity dates unavailable'
    return `${formatDate(validFromDate)} – ${formatDate(validToDate)}`
}

const getRenewalInfo = (validToDate: string): RenewalInfo | null => {
    if (!validToDate) {
        return null
    }

    const expiryDate = parseApiDateTime(validToDate)
    if (Number.isNaN(expiryDate.getTime())) {
        return null
    }

    const expiryDay = getTodayInAppTimeZone(expiryDate)
    const today = getTodayInAppTimeZone()
    const toUtcDay = (date: string) => {
        const [year, month, day] = date.split('-').map(Number)
        return Date.UTC(year, month - 1, day)
    }
    const millisecondsPerDay = 24 * 60 * 60 * 1000
    const daysUntilExpiry = Math.round((toUtcDay(expiryDay) - toUtcDay(today)) / millisecondsPerDay)

    if (daysUntilExpiry < 0) {
        const elapsedDays = Math.abs(daysUntilExpiry)
        return {
            tone: 'expired',
            label: `Expired ${elapsedDays} day${elapsedDays === 1 ? '' : 's'} ago. Renew immediately.`,
        }
    }

    if (daysUntilExpiry === 0) {
        return {
            tone: 'expired',
            label: 'Expires today. Renew immediately.',
        }
    }

    if (daysUntilExpiry <= 30) {
        return {
            tone: 'warning',
            label: `Expires in ${daysUntilExpiry} day${daysUntilExpiry === 1 ? '' : 's'}. Renewal is due soon.`,
        }
    }

    return {
        tone: 'active',
        label: `Valid for ${daysUntilExpiry} more day${daysUntilExpiry === 1 ? '' : 's'}.`,
    }
}

const isAllowedDocumentFile = (file: File) => {
    const mimeType = String(file.type || '').toLowerCase()
    return mimeType.startsWith('image/') || mimeType === 'application/pdf'
}

const DriverComplianceDocumentsUploadsMenuItem = () => {
    const { user } = useAuth()
    const [activeSection, setActiveSection] = useState<'home' | 'upload' | 'uploaded'>('home')
    const [documents, setDocuments] = useState<DriverComplianceDocumentRecord[]>([])
    const [documentCategories, setDocumentCategories] = useState<ComplianceDocumentCategoryOption[]>([])
    const [searchTerm, setSearchTerm] = useState('')
    const [currentPage, setCurrentPage] = useState(1)
    const [formData, setFormData] = useState<ComplianceDocumentFormState>({
        relatedTo: '',
        documentType: '',
        validFromDate: '',
        validToDate: '',
    })
    const [selectedFile, setSelectedFile] = useState<File | null>(null)
    const [fileInputKey, setFileInputKey] = useState(0)
    const [isLoading, setIsLoading] = useState(true)
    const [isRefreshing, setIsRefreshing] = useState(false)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [errorMessage, setErrorMessage] = useState('')
    const [statusMessage, setStatusMessage] = useState<StatusMessage>(null)

    const uploadedByName = buildUploadedByName(user?.firstName, user?.lastName)
    const renewalInfo = getRenewalInfo(formData.validToDate)
    const selectedCategory = documentCategories.find((category) => category.value === formData.relatedTo)
    const availableDocumentTypes = selectedCategory?.documentTypes || []
    const filteredDocuments = documents.filter((document) => {
        const query = searchTerm.trim().toLowerCase()
        return !query || [
            document.documentType,
            document.relatedTo,
            document.validFromDate,
            document.validToDate,
        ].some((value) => value?.toLowerCase().includes(query))
    })
    const pageCount = Math.max(1, Math.ceil(filteredDocuments.length / LIST_PAGE_SIZE))
    const visiblePage = Math.min(currentPage, pageCount)
    const visibleDocuments = filteredDocuments.slice(
        (visiblePage - 1) * LIST_PAGE_SIZE,
        visiblePage * LIST_PAGE_SIZE
    )
    const recentDocuments = [...documents]
        .sort((left, right) => parseApiDateTime(right.createdAt).getTime() - parseApiDateTime(left.createdAt).getTime())
        .slice(0, 3)

    const loadDocuments = async (withLoader = true) => {
        if (withLoader) {
            setIsLoading(true)
        } else {
            setIsRefreshing(true)
        }

        setErrorMessage('')

        try {
            const response = await driverComplianceDocumentApi.getDocuments()
            setDocuments(response.data?.documents || [])
        } catch (error) {
            setErrorMessage(
                error instanceof Error ? error.message : 'Failed to load compliance documents.'
            )
        } finally {
            if (withLoader) {
                setIsLoading(false)
            } else {
                setIsRefreshing(false)
            }
        }
    }

    const loadDocumentOptions = async () => {
        try {
            const response = await driverComplianceDocumentApi.getOptions()
            const categories = response.data?.categories || []
            setDocumentCategories(categories)
            setFormData((current) => ({
                ...current,
                relatedTo: categories.some((category) => category.value === current.relatedTo)
                    ? current.relatedTo
                    : '',
            }))
        } catch (error) {
            setErrorMessage(error instanceof Error ? error.message : 'Failed to load document categories.')
        }
    }

    useEffect(() => {
        void loadDocuments(true)
        void loadDocumentOptions()
    }, [])

    const handleInputChange = (
        event: ChangeEvent<HTMLInputElement | HTMLSelectElement>
    ) => {
        const { name, value } = event.target

        setFormData((currentFormData) => name === 'relatedTo'
            ? {
                ...currentFormData,
                relatedTo: value as ComplianceDocumentRelatedTo,
                documentType: '',
            }
            : { ...currentFormData, [name]: value })
        setStatusMessage(null)
    }

    const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
        const nextFile = event.target.files?.[0] || null

        if (!nextFile) {
            setSelectedFile(null)
            return
        }

        if (!isAllowedDocumentFile(nextFile)) {
            setStatusMessage({
                tone: 'error',
                message: 'Only PDF or image files are allowed for compliance documents.',
            })
            event.target.value = ''
            return
        }

        if (nextFile.size > MAX_DOCUMENT_SIZE_BYTES) {
            setStatusMessage({
                tone: 'error',
                message: 'The compliance document must be 10MB or smaller.',
            })
            event.target.value = ''
            return
        }

        setSelectedFile(nextFile)
        setStatusMessage(null)
    }

    const resetForm = () => {
        setFormData({
            relatedTo: '',
            documentType: '',
            validFromDate: '',
            validToDate: '',
        })
        setSelectedFile(null)
        setFileInputKey((currentValue) => currentValue + 1)
        setStatusMessage(null)
    }

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()

        if (!formData.relatedTo) {
            setStatusMessage({ tone: 'error', message: 'Choose whether this document is for a driver or vehicle.' })
            return
        }

        if (!formData.documentType) {
            setStatusMessage({
                tone: 'error',
                message: 'Choose a document type before uploading.',
            })
            return
        }

        if (!formData.validFromDate || !formData.validToDate) {
            setStatusMessage({
                tone: 'error',
                message: 'Choose both validity dates before uploading.',
            })
            return
        }

        if (new Date(`${formData.validToDate}T00:00:00`).getTime() < new Date(`${formData.validFromDate}T00:00:00`).getTime()) {
            setStatusMessage({
                tone: 'error',
                message: 'Validity To must be the same as or later than Validity From.',
            })
            return
        }

        if (!selectedFile) {
            setStatusMessage({
                tone: 'error',
                message: 'Add a scanned document file before uploading.',
            })
            return
        }

        setIsSubmitting(true)
        setErrorMessage('')
        setStatusMessage(null)

        const payload = new FormData()
        payload.append('relatedTo', formData.relatedTo)
        payload.append('documentType', formData.documentType)
        payload.append('validFromDate', formData.validFromDate)
        payload.append('validToDate', formData.validToDate)
        payload.append('documentFile', selectedFile)

        try {
            const response = await driverComplianceDocumentApi.createDocument(payload)
            const nextDocument = response.data?.document

            if (nextDocument) {
                setDocuments((currentDocuments) => [nextDocument, ...currentDocuments])
            }

            resetForm()
            setStatusMessage({
                tone: 'success',
                message: 'Compliance document uploaded successfully.',
            })
        } catch (error) {
            setStatusMessage({
                tone: 'error',
                message: error instanceof Error ? error.message : 'Failed to upload compliance document.',
            })
        } finally {
            setIsSubmitting(false)
        }
    }

    if (isLoading) {
        return <Loader variant="section" label="Loading compliance documents" />
    }

    return (
        <section className="driverComplianceDocuments">
            <div className="driverComplianceDocuments__header">
                <div>
                    <h3 className="driverComplianceDocuments__title">Compliance Documents</h3>
                    <p className="driverComplianceDocuments__description">
                        Upload driver or vehicle compliance documents and keep an eye on expiry dates
                        before renewal is due.
                    </p>
                </div>

                <button
                    type="button"
                    className="driverComplianceDocuments__ghostButton"
                    onClick={() => void loadDocuments(false)}
                    disabled={isRefreshing || isSubmitting}
                >
                    {isRefreshing ? 'Refreshing...' : 'Refresh'}
                </button>
            </div>

            {errorMessage ? (
                <p className="driverComplianceDocuments__status driverComplianceDocuments__status--error">
                    {errorMessage}
                </p>
            ) : null}

            {statusMessage ? (
                <p
                    className={
                        statusMessage.tone === 'success'
                            ? 'driverComplianceDocuments__status driverComplianceDocuments__status--success'
                            : 'driverComplianceDocuments__status driverComplianceDocuments__status--error'
                    }
                >
                    {statusMessage.message}
                </p>
            ) : null}

            <nav className="driverComplianceDocuments__sectionNav" aria-label="Compliance document sections">
                <button
                    type="button"
                    className={`driverComplianceDocuments__sectionButton${activeSection === 'upload' ? ' driverComplianceDocuments__sectionButton--active' : ''}`}
                    onClick={() => setActiveSection('upload')}
                    aria-pressed={activeSection === 'upload'}
                >
                    <strong>Upload a document</strong>
                    <span>Add a new driver or vehicle document</span>
                </button>
                <button
                    type="button"
                    className={`driverComplianceDocuments__sectionButton${activeSection === 'uploaded' ? ' driverComplianceDocuments__sectionButton--active' : ''}`}
                    onClick={() => setActiveSection('uploaded')}
                    aria-pressed={activeSection === 'uploaded'}
                >
                    <strong>Uploaded documents</strong>
                    <span>{documents.length} saved document{documents.length === 1 ? '' : 's'}</span>
                </button>
            </nav>

            <div className="driverComplianceDocuments__content">
                {activeSection === 'upload' ? (
                <section className="driverComplianceDocuments__panel">
                    <div className="driverComplianceDocuments__panelHeader">
                        <h4>Upload Document</h4>
                        <span>10MB file max</span>
                    </div>

                    <form className="driverComplianceDocuments__form" onSubmit={handleSubmit}>
                        <div className="driverComplianceDocuments__formGrid">
                            <label className="driverComplianceDocuments__field">
                                <span>Document Related To</span>
                                <select
                                    name="relatedTo"
                                    value={formData.relatedTo}
                                    onChange={handleInputChange}
                                >
                                    <option value="">Select driver or vehicle</option>
                                    {documentCategories.map((category) => (
                                        <option key={category.value} value={category.value}>{category.label}</option>
                                    ))}
                                </select>
                            </label>

                            <label className="driverComplianceDocuments__field">
                                <span>Document Type</span>
                                <select
                                    name="documentType"
                                    value={formData.documentType}
                                    disabled={!formData.relatedTo}
                                    onChange={handleInputChange}
                                >
                                    <option value="">{formData.relatedTo ? 'Select document type' : 'Select Driver or Vehicle first'}</option>
                                    {availableDocumentTypes.map((documentType) => (
                                        <option key={documentType.value} value={documentType.value}>
                                            {documentType.label}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="driverComplianceDocuments__field">
                                <span>Validity From</span>
                                <input
                                    type="date"
                                    name="validFromDate"
                                    value={formData.validFromDate}
                                    onChange={handleInputChange}
                                />
                            </label>

                            <label className="driverComplianceDocuments__field">
                                <span>Validity To</span>
                                <input
                                    type="date"
                                    name="validToDate"
                                    value={formData.validToDate}
                                    onChange={handleInputChange}
                                />
                            </label>

                            <label className="driverComplianceDocuments__field">
                                <span>Uploaded By</span>
                                <input type="text" value={uploadedByName} readOnly aria-readonly="true" />
                            </label>
                        </div>

                        {renewalInfo ? (
                            <div
                                className={
                                    renewalInfo.tone === 'expired'
                                        ? 'driverComplianceDocuments__renewalNotice driverComplianceDocuments__renewalNotice--expired'
                                        : renewalInfo.tone === 'warning'
                                          ? 'driverComplianceDocuments__renewalNotice driverComplianceDocuments__renewalNotice--warning'
                                          : 'driverComplianceDocuments__renewalNotice driverComplianceDocuments__renewalNotice--active'
                                }
                            >
                                {renewalInfo.label}
                            </div>
                        ) : null}

                        <div className="driverComplianceDocuments__uploadPanel">
                            <div className="driverComplianceDocuments__uploadHeader">
                                <h5>Copy of the Document</h5>
                                <p>Disclaimer: Please upload a clear scanned document.</p>
                            </div>

                            <input
                                key={fileInputKey}
                                type="file"
                                accept="application/pdf,image/*"
                                onChange={handleFileChange}
                            />

                            <p className="driverComplianceDocuments__fileMeta">
                                {selectedFile
                                    ? `${selectedFile.name} • ${Math.max(
                                          1,
                                          Math.round(selectedFile.size / 1024)
                                      )} KB`
                                    : 'No file selected yet.'}
                            </p>
                        </div>

                        <div className="driverComplianceDocuments__actions">
                            <button
                                type="button"
                                className="driverComplianceDocuments__ghostButton"
                                onClick={resetForm}
                                disabled={isSubmitting}
                            >
                                Reset
                            </button>

                            <button
                                type="submit"
                                className="driverComplianceDocuments__primaryButton"
                                disabled={isSubmitting}
                            >
                                {isSubmitting ? 'Uploading...' : 'Upload document'}
                            </button>
                        </div>
                    </form>
                </section>
                ) : activeSection === 'uploaded' ? (
                <section className="driverComplianceDocuments__panel">
                    <div className="driverComplianceDocuments__panelHeader">
                        <h4>Uploaded Documents</h4>
                        <span>{filteredDocuments.length} record{filteredDocuments.length === 1 ? '' : 's'}</span>
                    </div>

                    {documents.length > 0 ? (
                        <input
                            type="search"
                            aria-label="Search compliance documents"
                            placeholder="Search document type or related record..."
                            value={searchTerm}
                            onChange={(event) => {
                                setSearchTerm(event.target.value)
                                setCurrentPage(1)
                            }}
                            className="driverComplianceDocuments__search"
                        />
                    ) : null}

                    {filteredDocuments.length === 0 ? (
                        <p className="driverComplianceDocuments__emptyText">
                            {documents.length === 0
                                ? 'No compliance documents have been uploaded yet.'
                                : 'No documents match your search.'}
                        </p>
                    ) : (
                        <ul className="driverComplianceDocuments__documentList">
                            {visibleDocuments.map((document) => {
                                const documentRenewalInfo = getRenewalInfo(document.validToDate)

                                return (
                                    <li key={document.id} className="driverComplianceDocuments__documentCard">
                                        <div className="driverComplianceDocuments__documentTop">
                                            <div>
                                                <strong>{document.documentType}</strong>
                                                <span className="driverComplianceDocuments__validityRange">
                                                    Valid: {formatDateRange(document.validFromDate, document.validToDate)}
                                                </span>
                                            </div>

                                            {documentRenewalInfo ? (
                                                <span
                                                    className={
                                                        documentRenewalInfo.tone === 'expired'
                                                            ? 'driverComplianceDocuments__badge driverComplianceDocuments__badge--expired'
                                                            : documentRenewalInfo.tone === 'warning'
                                                              ? 'driverComplianceDocuments__badge driverComplianceDocuments__badge--warning'
                                                              : 'driverComplianceDocuments__badge driverComplianceDocuments__badge--active'
                                                    }
                                                >
                                                    {documentRenewalInfo.tone === 'expired'
                                                        ? 'Expired'
                                                        : documentRenewalInfo.tone === 'warning'
                                                          ? 'Renew Soon'
                                                          : 'Active'}
                                                </span>
                                            ) : null}
                                        </div>

                                        <p className="driverComplianceDocuments__documentReminder">
                                            {documentRenewalInfo?.label || 'Validity range not available.'}
                                        </p>

                                        <div className="driverComplianceDocuments__metaGrid">
                                            <div>
                                                <span>Related To</span>
                                                <strong>{document.relatedTo}</strong>
                                            </div>

                                            <div>
                                                <span>Uploaded By</span>
                                                <strong>{document.uploadedBy}</strong>
                                            </div>

                                            <div>
                                                <span>Uploaded At</span>
                                                <strong>{formatTimestamp(document.createdAt)}</strong>
                                            </div>

                                            <div>
                                                <span>File</span>
                                                <strong>{document.fileName}</strong>
                                            </div>
                                        </div>

                                        <a
                                            className="driverComplianceDocuments__fileLink"
                                            href={document.fileUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            Open document
                                        </a>
                                    </li>
                                )
                            })}
                        </ul>
                    )}
                    <ListPagination
                        page={visiblePage}
                        totalItems={filteredDocuments.length}
                        onPageChange={setCurrentPage}
                        itemLabel="documents"
                    />
                </section>
                ) : (
                    <section className="driverComplianceDocuments__panel">
                        <div className="driverComplianceDocuments__panelHeader">
                            <h4>Recently Uploaded</h4>
                            <span>Latest {recentDocuments.length} document{recentDocuments.length === 1 ? '' : 's'}</span>
                        </div>

                        {recentDocuments.length > 0 ? (
                            <ul className="driverComplianceDocuments__documentList">
                                {recentDocuments.map((document) => (
                                    <li key={document.id} className="driverComplianceDocuments__documentCard">
                                        <div className="driverComplianceDocuments__documentTop">
                                            <div>
                                                <strong>{document.documentType}</strong>
                                                <span>{document.relatedTo} · Uploaded {formatTimestamp(document.createdAt)}</span>
                                            </div>
                                            <span className="driverComplianceDocuments__validityRange">
                                                Valid: {formatDateRange(document.validFromDate, document.validToDate)}
                                            </span>
                                        </div>
                                        <a
                                            className="driverComplianceDocuments__fileLink"
                                            href={document.fileUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            Open document
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="driverComplianceDocuments__emptyText">No documents have been uploaded yet. Upload a document to see it here.</p>
                        )}

                        <div className="driverComplianceDocuments__actions">
                            <button
                                type="button"
                                className="driverComplianceDocuments__primaryButton"
                                onClick={() => setActiveSection('upload')}
                            >
                                Upload a document
                            </button>
                            <button
                                type="button"
                                className="driverComplianceDocuments__ghostButton"
                                onClick={() => setActiveSection('uploaded')}
                            >
                                View all uploaded documents
                            </button>
                        </div>
                    </section>
                )}
            </div>
        </section>
    )
}

export default DriverComplianceDocumentsUploadsMenuItem
