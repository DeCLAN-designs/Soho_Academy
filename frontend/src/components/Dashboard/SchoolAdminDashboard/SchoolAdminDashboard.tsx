import { useEffect, useMemo, useState } from 'react'
import { formatDateInAppTimeZone } from '../../../utils/dateTime'
import type { FormEvent } from 'react'
import { studentApi } from '../../../lib/api'
import type {
    CreateStudentAdmissionPayload,
    StudentDashboardData,
    StudentRecord,
    UpdateStudentMasterDataPayload,
} from '../../../lib/api'
import type { DashboardRoleConfig } from '../dashboard.types'
import Loader from '../../Loader/Loader'
import ListPagination, { LIST_PAGE_SIZE } from '../shared/ListPagination'
import MessagingView from '../shared/MessagingView'
import { Announcements } from '../TransportManagerDashboard/Tabs/Communication/Tabs'
import './SchoolAdminDashboard.css'

type SchoolAdminDashboardProps = {
    activeSection: string
}

const gradeOptions = ['Playgroup', 'PP1', 'PP2', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const
const streamOptions = ['Peace', 'Joy', 'Hope', 'Grace', 'Humble'] as const

const initialAdmissionForm: CreateStudentAdmissionPayload = {
    admissionNumber: '',
    firstName: '',
    lastName: '',
    grade: '',
    stream: '',
    parentContact: '',
    parentIdType: 'ID',
    parentIdNumber: '',
    admissionDate: '',
}

const initialContactForm = {
    studentId: '',
    parentContact: '',
}

const initialIdentifierForm = {
    studentId: '',
    parentIdType: 'ID',
    parentIdNumber: '',
}

const initialWithdrawalForm = {
    studentId: '',
    withdrawalDate: '',
    withdrawalReason: '',
}

const initialMasterForm = {
    studentId: '',
    admissionNumber: '',
    firstName: '',
    lastName: '',
    grade: '',
    stream: '',
    admissionDate: '',
}

// eslint-disable-next-line react-refresh/only-export-components
export const schoolAdminDashboardConfig: DashboardRoleConfig = {
    title: 'School Admin Dashboard',
    subtitle: 'Manage student admissions, records, and lifecycle changes.',
    quickActions: ['Add Admission', 'Update Contact', 'Record Withdrawal'],
    navigation: [
        { id: 'overview', label: 'Overview' },
        { id: 'admissions', label: 'Admissions' },
        { id: 'contactChanges', label: 'Contact Changes' },
        { id: 'withdrawals', label: 'Withdrawals' },
        { id: 'masterData', label: 'Master Data' },
        { id: 'communication', label: 'Communication', children: [
            { id: 'messages', label: 'Messages' },
            { id: 'announcements', label: 'Announcements' },
        ] },
    ],
    sections: {
        overview: {
            heading: 'Student Operations Overview',
            description: 'Monitor admissions, withdrawals, and key student record metrics.',
            cards: [
                'Total student master records',
                'Active students for current term',
                'Withdrawn students tracking',
            ],
        },
        admissions: {
            heading: 'New Admissions',
            description: 'Add newly admitted students with grade, stream, and parent contact.',
            cards: [
                'Admission number uniqueness check',
                'Grade and stream assignment',
                'Parent contact captured on admission',
            ],
        },
        contactChanges: {
            heading: 'Parent Contact Changes',
            description: 'Update parent contacts and keep a complete change history.',
            cards: [
                'Single-student contact update',
                'Latest contact history log',
                'Change audit trail visibility',
            ],
        },
        withdrawals: {
            heading: 'Student Withdrawals',
            description: 'Record student withdrawals with effective date and reason.',
            cards: [
                'Withdrawal date recording',
                'Reason capture for reporting',
                'Status update to withdrawn',
            ],
        },
        masterData: {
            heading: 'Student Master Data',
            description: 'Maintain grade, stream, and admission-related student profile data.',
            cards: [
                'Edit grade and stream placement',
                'Correct admission profile fields',
                'Keep student directory current',
            ],
        },
        messages: {
            heading: 'Messages',
            description: 'Message school transport users and review conversations.',
            cards: [],
        },
        announcements: {
            heading: 'Announcements',
            description: 'Create and manage announcements for school audiences.',
            cards: [],
        },
    },
}

const formatDate = (value: string | null) => {
    if (!value) {
        return '-'
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return value
    }

    return formatDateInAppTimeZone(date)
}

const getStudentLabel = (student: StudentRecord) =>
    `${student.admissionNumber} - ${student.firstName} ${student.lastName} `

const SchoolAdminDashboard = ({ activeSection }: SchoolAdminDashboardProps) => {
    const defaultSection = schoolAdminDashboardConfig.navigation[0].id
    const section =
        schoolAdminDashboardConfig.sections[activeSection] ||
        schoolAdminDashboardConfig.sections[defaultSection]

    const [dashboardData, setDashboardData] = useState<StudentDashboardData | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [errorMessage, setErrorMessage] = useState('')
    const [successMessage, setSuccessMessage] = useState('')
    const [listSearch, setListSearch] = useState('')
    const [listPage, setListPage] = useState(1)

    const [admissionForm, setAdmissionForm] = useState(initialAdmissionForm)
    const [contactForm, setContactForm] = useState(initialContactForm)
    const [identifierForm, setIdentifierForm] = useState(initialIdentifierForm)
    const [withdrawalForm, setWithdrawalForm] = useState(initialWithdrawalForm)
    const [masterForm, setMasterForm] = useState(initialMasterForm)

    const students = useMemo(() => dashboardData?.students || [], [dashboardData?.students])
    const activeStudents = dashboardData?.admissions || []
    const withdrawnStudents = dashboardData?.withdrawals || []
    const parentContactChanges = dashboardData?.parentContactChanges || []

    useEffect(() => {
        setListPage(1)
    }, [activeSection])

    const searchMatches = (values: Array<string | null | undefined>) => {
        const query = listSearch.trim().toLowerCase()
        return !query || values.some((value) => value?.toLowerCase().includes(query))
    }

    const filteredAdmissions = activeStudents.filter((student) =>
        searchMatches([
            getStudentLabel(student),
            student.grade,
            student.stream,
            student.parentContact,
        ])
    )
    const filteredContactChanges = parentContactChanges.filter((change) =>
        searchMatches([
            change.studentName,
            change.previousContact,
            change.newContact,
            formatDate(change.changedAt),
        ])
    )
    const filteredWithdrawals = withdrawnStudents.filter((student) =>
        searchMatches([
            getStudentLabel(student),
            student.withdrawalDate,
            student.withdrawalReason,
        ])
    )
    const filteredStudents = students.filter((student) =>
        searchMatches([
            getStudentLabel(student),
            student.grade,
            student.stream,
            student.status,
        ])
    )

    const getPage = (totalItems: number) =>
        Math.min(listPage, Math.max(1, Math.ceil(totalItems / LIST_PAGE_SIZE)))
    const paginate = <T,>(items: T[], page = getPage(items.length)) =>
        items.slice((page - 1) * LIST_PAGE_SIZE, page * LIST_PAGE_SIZE)

    const studentMap = useMemo(() => {
        const entries = students.map((student) => [student.id, student] as const)
        return new Map(entries)
    }, [students])

    const loadDashboardData = async (withLoader = true) => {
        if (withLoader) {
            setIsLoading(true)
        }

        try {
            const response = await studentApi.getDashboardData()
            setDashboardData(response.data || null)
        } catch (error) {
            setErrorMessage(error instanceof Error ? error.message : 'Failed to load student data.')
        } finally {
            if (withLoader) {
                setIsLoading(false)
            }
        }
    }

    useEffect(() => {
        void loadDashboardData(true)
    }, [])

    const clearFlashMessages = () => {
        setErrorMessage('')
        setSuccessMessage('')
    }

    const handleAdmissionSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        clearFlashMessages()
        setIsSubmitting(true)

        try {
            await studentApi.createAdmission(admissionForm)
            setAdmissionForm(initialAdmissionForm)
            setSuccessMessage('Student admission created successfully.')
            await loadDashboardData(false)
        } catch (error) {
            setErrorMessage(error instanceof Error ? error.message : 'Failed to create student admission.')
        } finally {
            setIsSubmitting(false)
        }
    }

    const handleParentContactSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        clearFlashMessages()

        const studentId = Number(contactForm.studentId)
        if (!studentId) {
            setErrorMessage('Select a student to update contact details.')
            return
        }

        setIsSubmitting(true)

        try {
            await studentApi.updateParentContact(studentId, {
                parentContact: contactForm.parentContact,
            })
            setContactForm(initialContactForm)
            setSuccessMessage('Parent contact updated successfully.')
            await loadDashboardData(false)
        } catch (error) {
            setErrorMessage(error instanceof Error ? error.message : 'Failed to update parent contact.')
        } finally {
            setIsSubmitting(false)
        }
    }

    const handleParentIdentifierSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        clearFlashMessages()

        const studentId = Number(identifierForm.studentId)
        if (!studentId) {
            setErrorMessage('Select a student to update parent identifier.')
            return
        }

        setIsSubmitting(true)

        try {
            await studentApi.updateParentIdentifier(studentId, {
                parentIdType: identifierForm.parentIdType,
                parentIdNumber: identifierForm.parentIdNumber,
            })
            setIdentifierForm(initialIdentifierForm)
            setSuccessMessage('Parent identifier updated successfully.')
            await loadDashboardData(false)
        } catch (error) {
            setErrorMessage(
                error instanceof Error ? error.message : 'Failed to update parent identifier.'
            )
        } finally {
            setIsSubmitting(false)
        }
    }

    const handleWithdrawalSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        clearFlashMessages()

        const studentId = Number(withdrawalForm.studentId)
        if (!studentId) {
            setErrorMessage('Select an active student to record withdrawal.')
            return
        }

        setIsSubmitting(true)

        try {
            await studentApi.withdrawStudent(studentId, {
                withdrawalDate: withdrawalForm.withdrawalDate || undefined,
                withdrawalReason: withdrawalForm.withdrawalReason || undefined,
            })
            setWithdrawalForm(initialWithdrawalForm)
            setSuccessMessage('Student withdrawal recorded successfully.')
            await loadDashboardData(false)
        } catch (error) {
            setErrorMessage(error instanceof Error ? error.message : 'Failed to record student withdrawal.')
        } finally {
            setIsSubmitting(false)
        }
    }

    const handleMasterDataSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        clearFlashMessages()

        const studentId = Number(masterForm.studentId)
        if (!studentId) {
            setErrorMessage('Select a student to update master data.')
            return
        }

        const payload: UpdateStudentMasterDataPayload = {}

        if (masterForm.admissionNumber.trim()) {
            payload.admissionNumber = masterForm.admissionNumber.trim()
        }
        if (masterForm.firstName.trim()) {
            payload.firstName = masterForm.firstName.trim()
        }
        if (masterForm.lastName.trim()) {
            payload.lastName = masterForm.lastName.trim()
        }
        if (masterForm.grade.trim()) {
            payload.grade = masterForm.grade.trim()
        }
        if (masterForm.stream.trim()) {
            payload.stream = masterForm.stream.trim()
        }
        if (masterForm.admissionDate.trim()) {
            payload.admissionDate = masterForm.admissionDate.trim()
        }

        if (Object.keys(payload).length === 0) {
            setErrorMessage('Enter at least one field to update in master data.')
            return
        }

        setIsSubmitting(true)

        try {
            await studentApi.updateMasterData(studentId, payload)
            setMasterForm(initialMasterForm)
            setSuccessMessage('Student master data updated successfully.')
            await loadDashboardData(false)
        } catch (error) {
            setErrorMessage(error instanceof Error ? error.message : 'Failed to update student master data.')
        } finally {
            setIsSubmitting(false)
        }
    }

    const renderOverviewContent = () => (
        <div className="schoolAdminPanel">
            <div className="schoolAdminStats">
                <article className="schoolAdminStatCard">
                    <p>Total Students</p>
                    <strong>{dashboardData?.summary.totalStudents || 0}</strong>
                </article>
                <article className="schoolAdminStatCard">
                    <p>Active Students</p>
                    <strong>{dashboardData?.summary.activeStudents || 0}</strong>
                </article>
                <article className="schoolAdminStatCard">
                    <p>Withdrawn Students</p>
                    <strong>{dashboardData?.summary.withdrawnStudents || 0}</strong>
                </article>
            </div>

            <div className="schoolAdminLists">
                <div>
                    <h3>Recent Admissions</h3>
                    <ul>
	                        {activeStudents.slice(0, 5).map((student) => (
	                            <li key={student.id}>
	                                <span>{getStudentLabel(student)}</span>
	                                <span>{student.grade} {student.stream}</span>
	                            </li>
	                        ))}
                        {activeStudents.length === 0 ? <li>No active admissions found.</li> : null}
                    </ul>
                </div>

                <div>
                    <h3>Recent Withdrawals</h3>
                    <ul>
                        {withdrawnStudents.slice(0, 5).map((student) => (
                            <li key={student.id}>
                                <span>{getStudentLabel(student)}</span>
                                <span>{formatDate(student.withdrawalDate)}</span>
                            </li>
                        ))}
                        {withdrawnStudents.length === 0 ? <li>No withdrawals recorded.</li> : null}
                    </ul>
                </div>
            </div>
        </div>
    )

    const renderAdmissionsContent = () => (
        <div className="schoolAdminPanel schoolAdminPanel--split">
            <form className="schoolAdminForm" onSubmit={handleAdmissionSubmit}>
                <h3>Add New Admission</h3>
                <fieldset className="schoolAdminFieldset">
                    <legend>Student Details</legend>
                    <div className="schoolAdminGrid">
                        <label>
                            Admission Number
                            <input
                                name="admissionNumber"
                                placeholder="OA/001/2025"
                                value={admissionForm.admissionNumber}
                                onChange={(event) =>
                                    setAdmissionForm((current) => ({
                                        ...current,
                                        admissionNumber: event.target.value,
                                    }))
                                }
                                required
                            />
                        </label>
                        <label>
                            First Name
                            <input
                                name="firstName"
                                placeholder="John"
                                value={admissionForm.firstName}
                                onChange={(event) =>
                                    setAdmissionForm((current) => ({
                                        ...current,
                                        firstName: event.target.value,
                                    }))
                                }
                                required
                            />
                        </label>
                        <label>
                            Last Name
                            <input
                                name="lastName"
                                placeholder="Doe"
                                value={admissionForm.lastName}
                                onChange={(event) =>
                                    setAdmissionForm((current) => ({
                                        ...current,
                                        lastName: event.target.value,
                                    }))
                                }
                                required
                            />
                        </label>
                    </div>
                </fieldset>

                <fieldset className="schoolAdminFieldset">
                    <legend>Placement</legend>
                    <div className="schoolAdminGrid">
                        <label>
                            Grade
                            <select
                                name="grade"
                                value={admissionForm.grade}
                                onChange={(event) =>
                                    setAdmissionForm((current) => ({ ...current, grade: event.target.value }))
                                }
                                required
                            >
                                <option value="">Select grade</option>
                                {gradeOptions.map((grade) => (
                                    <option key={grade} value={grade}>
                                        {grade}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            Stream
                            <select
                                name="stream"
                                value={admissionForm.stream}
                                onChange={(event) =>
                                    setAdmissionForm((current) => ({ ...current, stream: event.target.value }))
                                }
                                required
                            >
                                <option value="">Select stream</option>
                                {streamOptions.map((stream) => (
                                    <option key={stream} value={stream}>
                                        {stream}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>
                </fieldset>

                <fieldset className="schoolAdminFieldset">
                    <legend>Contact & Date</legend>
                    <div className="schoolAdminGrid">
                        <label>
                            Parent Contact
                            <input
                                name="parentContact"
                                value={admissionForm.parentContact}
                                onChange={(event) =>
                                    setAdmissionForm((current) => ({
                                        ...current,
                                        parentContact: event.target.value.replace(/\D/g, ''),
                                    }))
                                }
                                required
                            />
                        </label>
                        <label>
                            Parent ID / Passport
                            <div style={{ display: 'flex', gap: '12px' }}>
                                <select
                                    name="parentIdType"
                                    value={admissionForm.parentIdType}
                                    onChange={(event) =>
                                        setAdmissionForm((current) => ({
                                            ...current,
                                            parentIdType: event.target.value,
                                        }))
                                    }
                                    required
                                >
                                    <option value="ID">ID</option>
                                    <option value="PASSPORT">Passport</option>
                                </select>
                                <input
                                    name="parentIdNumber"
                                    value={admissionForm.parentIdNumber}
                                    onChange={(event) =>
                                        setAdmissionForm((current) => ({
                                            ...current,
                                            parentIdNumber: event.target.value,
                                        }))
                                    }
                                    required
                                    placeholder="Enter identifier number"
                                />
                            </div>
                        </label>
                        <label>
                            Admission Date
                            <input
                                type="date"
                                name="admissionDate"
                                value={admissionForm.admissionDate}
                                onChange={(event) =>
                                    setAdmissionForm((current) => ({
                                        ...current,
                                        admissionDate: event.target.value,
                                    }))
                                }
                            />
                        </label>
                    </div>
                </fieldset>

                <button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Saving...' : 'Save Admission'}
                </button>

                {isSubmitting ? <Loader variant="inline" label="Saving admission" /> : null}
            </form>

            <div className="schoolAdminRecords">
                <h3>Active Admissions</h3>
                <input
                    className="schoolAdminRecordsSearch"
                    type="search"
                    aria-label="Search active admissions"
                    placeholder="Search students..."
                    value={listSearch}
                    onChange={(event) => {
                        setListSearch(event.target.value)
                        setListPage(1)
                    }}
                />
                <ul>
	                    {paginate(filteredAdmissions).map((student) => (
	                        <li key={student.id}>
	                            <span>{getStudentLabel(student)}</span>
	                            <span>{student.grade} {student.stream}</span>
	                            <span>{student.parentContact}</span>
	                        </li>
	                    ))}
                    {filteredAdmissions.length === 0 ? <li>No active admissions match your search.</li> : null}
                </ul>
                <ListPagination
                    page={getPage(filteredAdmissions.length)}
                    totalItems={filteredAdmissions.length}
                    onPageChange={setListPage}
                    itemLabel="admissions"
                />
            </div>
        </div>
    )

    const renderContactChangesContent = () => (
        <div className="schoolAdminPanel schoolAdminPanel--split">
            <form className="schoolAdminForm" onSubmit={handleParentContactSubmit}>
                <h3>Update Parent Contact</h3>
                <fieldset className="schoolAdminFieldset">
                    <legend>Contact Change</legend>
                    <div className="schoolAdminGrid">
                        <label>
                            Student
                            <select
                                value={contactForm.studentId}
                                onChange={(event) =>
                                    setContactForm((current) => ({ ...current, studentId: event.target.value }))
                                }
                                required
                            >
                                <option value="">Select student</option>
                                {students.map((student) => (
                                    <option key={student.id} value={student.id}>
                                        {getStudentLabel(student)}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            New Parent Contact
                            <input
                                value={contactForm.parentContact}
                                onChange={(event) =>
                                    setContactForm((current) => ({
                                        ...current,
                                        parentContact: event.target.value.replace(/\D/g, ''),
                                    }))
                                }
                                required
                            />
                        </label>
                    </div>
                </fieldset>

                <button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Updating...' : 'Update Contact'}
                </button>

                {isSubmitting ? <Loader variant="inline" label="Updating contact" /> : null}
            </form>

            <form className="schoolAdminForm" onSubmit={handleParentIdentifierSubmit}>
                <h3>Update Parent ID / Passport</h3>
                <fieldset className="schoolAdminFieldset">
                    <legend>Identifier Change</legend>
                    <div className="schoolAdminGrid">
                        <label>
                            Student
                            <select
                                value={identifierForm.studentId}
                                onChange={(event) =>
                                    setIdentifierForm((current) => ({
                                        ...current,
                                        studentId: event.target.value,
                                    }))
                                }
                                required
                            >
                                <option value="">Select student</option>
                                {students.map((student) => (
                                    <option key={student.id} value={student.id}>
                                        {getStudentLabel(student)}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            Parent ID / Passport
                            <div style={{ display: 'flex', gap: '12px' }}>
                                <select
                                    name="parentIdType"
                                    value={identifierForm.parentIdType}
                                    onChange={(event) =>
                                        setIdentifierForm((current) => ({
                                            ...current,
                                            parentIdType: event.target.value,
                                        }))
                                    }
                                    required
                                    style={{ flex: 1 }}
                                >
                                    <option value="ID">ID</option>
                                    <option value="PASSPORT">Passport</option>
                                </select>
                                <input
                                    name="parentIdNumber"
                                    value={identifierForm.parentIdNumber}
                                    onChange={(event) =>
                                        setIdentifierForm((current) => ({
                                            ...current,
                                            parentIdNumber: event.target.value,
                                        }))
                                    }
                                    required
                                    placeholder="Enter identifier number"
                                    style={{ flex: 1 }}
                                />
                            </div>
                        </label>
                    </div>
                </fieldset>

                <button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Updating...' : 'Update Identifier'}
                </button>

                {isSubmitting ? (
                    <Loader variant="inline" label="Updating identifier" />
                ) : null}
            </form>

            <div className="schoolAdminRecords">
                <h3>Contact Change History</h3>
                <input
                    className="schoolAdminRecordsSearch"
                    type="search"
                    aria-label="Search contact changes"
                    placeholder="Search student or contact..."
                    value={listSearch}
                    onChange={(event) => {
                        setListSearch(event.target.value)
                        setListPage(1)
                    }}
                />
                <ul>
                    {paginate(filteredContactChanges).map((change) => (
                        <li key={change.id}>
                            <span>{change.studentName}</span>
                            <span>
                                {change.previousContact}
                                {' -> '}
                                {change.newContact}
                            </span>
                            <span>{formatDate(change.changedAt)}</span>
                        </li>
                    ))}
                    {filteredContactChanges.length === 0 ? <li>No contact changes match your search.</li> : null}
                </ul>
                <ListPagination
                    page={getPage(filteredContactChanges.length)}
                    totalItems={filteredContactChanges.length}
                    onPageChange={setListPage}
                    itemLabel="contact changes"
                />
            </div>
        </div>
    )

    const renderWithdrawalsContent = () => (
        <div className="schoolAdminPanel schoolAdminPanel--split">
            <form className="schoolAdminForm" onSubmit={handleWithdrawalSubmit}>
                <h3>Record Student Withdrawal</h3>
                <fieldset className="schoolAdminFieldset">
                    <legend>Withdrawal Details</legend>
                    <div className="schoolAdminGrid">
                        <label>
                            Active Student
                            <select
                                value={withdrawalForm.studentId}
                                onChange={(event) =>
                                    setWithdrawalForm((current) => ({
                                        ...current,
                                        studentId: event.target.value,
                                    }))
                                }
                                required
                            >
                                <option value="">Select student</option>
                                {activeStudents.map((student) => (
                                    <option key={student.id} value={student.id}>
                                        {getStudentLabel(student)}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            Withdrawal Date
                            <input
                                type="date"
                                value={withdrawalForm.withdrawalDate}
                                onChange={(event) =>
                                    setWithdrawalForm((current) => ({
                                        ...current,
                                        withdrawalDate: event.target.value,
                                    }))
                                }
                            />
                        </label>
                        <label className="schoolAdminFullWidth">
                            Withdrawal Reason
                            <input
                                value={withdrawalForm.withdrawalReason}
                                onChange={(event) =>
                                    setWithdrawalForm((current) => ({
                                        ...current,
                                        withdrawalReason: event.target.value,
                                    }))
                                }
                                placeholder="Optional"
                            />
                        </label>
                    </div>
                </fieldset>

                <button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Saving...' : 'Save Withdrawal'}
                </button>

                {isSubmitting ? <Loader variant="inline" label="Saving withdrawal" /> : null}
            </form>

            <div className="schoolAdminRecords">
                <h3>Withdrawn Students</h3>
                <input
                    className="schoolAdminRecordsSearch"
                    type="search"
                    aria-label="Search withdrawn students"
                    placeholder="Search students..."
                    value={listSearch}
                    onChange={(event) => {
                        setListSearch(event.target.value)
                        setListPage(1)
                    }}
                />
                <ul>
                    {paginate(filteredWithdrawals).map((student) => (
                        <li key={student.id}>
                            <span>{getStudentLabel(student)}</span>
                            <span>{formatDate(student.withdrawalDate)}</span>
                            <span>{student.withdrawalReason || '-'}</span>
                        </li>
                    ))}
                    {filteredWithdrawals.length === 0 ? <li>No withdrawn students match your search.</li> : null}
                </ul>
                <ListPagination
                    page={getPage(filteredWithdrawals.length)}
                    totalItems={filteredWithdrawals.length}
                    onPageChange={setListPage}
                    itemLabel="withdrawals"
                />
            </div>
        </div>
    )

    const renderMasterDataContent = () => (
        <div className="schoolAdminPanel schoolAdminPanel--split">
            <form className="schoolAdminForm" onSubmit={handleMasterDataSubmit}>
                <h3>Update Student Master Data</h3>
                <fieldset className="schoolAdminFieldset">
                    <legend>Student</legend>
                    <div className="schoolAdminGrid">
                        <label className="schoolAdminFullWidth">
                            Student
                            <select
                                value={masterForm.studentId}
                                onChange={(event) => {
                                    const nextStudentId = event.target.value
                                    const selectedStudent = nextStudentId
                                        ? studentMap.get(Number(nextStudentId))
                                        : null

                                    setMasterForm({
                                        studentId: nextStudentId,
                                        admissionNumber: selectedStudent?.admissionNumber || '',
                                        firstName: selectedStudent?.firstName || '',
                                        lastName: selectedStudent?.lastName || '',
                                        grade: selectedStudent?.grade || '',
                                        stream: selectedStudent?.stream || '',
                                        admissionDate: selectedStudent?.admissionDate || '',
                                    })
                                }}
                                required
                            >
                                <option value="">Select student</option>
                                {students.map((student) => (
                                    <option key={student.id} value={student.id}>
                                        {getStudentLabel(student)}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>
                </fieldset>

                <fieldset className="schoolAdminFieldset">
                    <legend>Profile</legend>
                    <div className="schoolAdminGrid">
                        <label>
                            Admission Number
                            <input
                                value={masterForm.admissionNumber}
                                onChange={(event) =>
                                    setMasterForm((current) => ({
                                        ...current,
                                        admissionNumber: event.target.value,
                                    }))
                                }
                            />
                        </label>
                        <label>
                            First Name
                            <input
                                value={masterForm.firstName}
                                onChange={(event) =>
                                    setMasterForm((current) => ({ ...current, firstName: event.target.value }))
                                }
                            />
                        </label>
                        <label>
                            Last Name
                            <input
                                value={masterForm.lastName}
                                onChange={(event) =>
                                    setMasterForm((current) => ({ ...current, lastName: event.target.value }))
                                }
                            />
                        </label>
                    </div>
                </fieldset>

                <fieldset className="schoolAdminFieldset">
                    <legend>Placement</legend>
                    <div className="schoolAdminGrid">
                        <label>
                            Grade
                            <select
                                value={masterForm.grade}
                                onChange={(event) =>
                                    setMasterForm((current) => ({ ...current, grade: event.target.value }))
                                }
                            >
                                <option value="">Select grade</option>
                                {gradeOptions.map((grade) => (
                                    <option key={grade} value={grade}>
                                        {grade}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            Stream
                            <select
                                value={masterForm.stream}
                                onChange={(event) =>
                                    setMasterForm((current) => ({ ...current, stream: event.target.value }))
                                }
                            >
                                <option value="">Select stream</option>
                                {streamOptions.map((stream) => (
                                    <option key={stream} value={stream}>
                                        {stream}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>
                </fieldset>

                <fieldset className="schoolAdminFieldset">
                    <legend>Admission</legend>
                    <div className="schoolAdminGrid">
                        <label>
                            Admission Date
                            <input
                                type="date"
                                value={masterForm.admissionDate}
                                onChange={(event) =>
                                    setMasterForm((current) => ({
                                        ...current,
                                        admissionDate: event.target.value,
                                    }))
                                }
                            />
                        </label>
                    </div>
                </fieldset>

                <button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Saving...' : 'Save Master Data'}
                </button>

                {isSubmitting ? <Loader variant="inline" label="Saving master data" /> : null}
            </form>

            <div className="schoolAdminRecords">
                <h3>Student Master Data List</h3>
                <input
                    className="schoolAdminRecordsSearch"
                    type="search"
                    aria-label="Search student master data"
                    placeholder="Search students..."
                    value={listSearch}
                    onChange={(event) => {
                        setListSearch(event.target.value)
                        setListPage(1)
                    }}
                />
                <ul>
	                    {paginate(filteredStudents).map((student) => (
	                        <li key={student.id}>
	                            <span>{getStudentLabel(student)}</span>
	                            <span>{student.grade} {student.stream}</span>
	                            <span>{student.status}</span>
	                        </li>
	                    ))}
                    {filteredStudents.length === 0 ? <li>No students match your search.</li> : null}
                </ul>
                <ListPagination
                    page={getPage(filteredStudents.length)}
                    totalItems={filteredStudents.length}
                    onPageChange={setListPage}
                    itemLabel="students"
                />
            </div>
        </div>
    )

    const renderSectionContent = () => {
        if (isLoading) {
            return <Loader variant="section" label="Loading student data" />
        }

        switch (activeSection) {
            case 'admissions':
                return renderAdmissionsContent()
            case 'contactChanges':
                return renderContactChangesContent()
            case 'withdrawals':
                return renderWithdrawalsContent()
            case 'masterData':
                return renderMasterDataContent()
            case 'messages':
                return <MessagingView allowedRecipients={['Transport Manager', 'Fuel Manager', 'Driver', 'Bus Assistant', 'Parent']} />
            case 'announcements':
                return <Announcements />
            case 'overview':
            default:
                return renderOverviewContent()
        }
    }

    return (
        <>
            <div className="dashboardCards">
                {section.cards.map((card) => (
                    <article key={card} className="dashboardCard">
                        <p>{card}</p>
                    </article>
                ))}
            </div>

            {errorMessage ? <p className="schoolAdminStatus schoolAdminStatus--error">{errorMessage}</p> : null}
            {successMessage ? <p className="schoolAdminStatus schoolAdminStatus--success">{successMessage}</p> : null}

            {renderSectionContent()}
        </>
    )
}

export default SchoolAdminDashboard
