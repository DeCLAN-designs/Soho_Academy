import './ListPagination.css'

export const LIST_PAGE_SIZE = 10

type ListPaginationProps = {
    page: number
    totalItems: number
    onPageChange: (page: number) => void
    itemLabel: string
    pageSize?: number
}

const ListPagination = ({
    page,
    totalItems,
    onPageChange,
    itemLabel,
    pageSize = LIST_PAGE_SIZE,
}: ListPaginationProps) => {
    if (totalItems === 0) return null

    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
    const visiblePage = Math.min(Math.max(1, page), totalPages)
    const firstItem = (visiblePage - 1) * pageSize + 1
    const lastItem = Math.min(visiblePage * pageSize, totalItems)

    return (
        <nav className="dashboard-list-pagination" aria-label={`${itemLabel} pagination`}>
            <span>
                Showing {firstItem}–{lastItem} of {totalItems} {itemLabel}
            </span>
            {totalPages > 1 ? (
                <div className="dashboard-list-pagination__controls">
                    <button
                        type="button"
                        onClick={() => onPageChange(visiblePage - 1)}
                        disabled={visiblePage === 1}
                    >
                        Previous
                    </button>
                    <span>Page {visiblePage} of {totalPages}</span>
                    <button
                        type="button"
                        onClick={() => onPageChange(visiblePage + 1)}
                        disabled={visiblePage === totalPages}
                    >
                        Next
                    </button>
                </div>
            ) : null}
        </nav>
    )
}

export default ListPagination
