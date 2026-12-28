import { FiArrowLeft, FiArrowRight } from "react-icons/fi";

const PaginationControls = ({ page, totalPages, isFetching, onPageChange }) => {
	if (totalPages <= 1) return null;

	return (
		<nav
			aria-label="Pagination"
			className="mt-5 flex items-center justify-between px-4 pb-5"
		>
			<p className="text-xs text-white/45">
				Page {page} of {totalPages}
			</p>
			<div className="flex gap-2">
				{page > 1 && (
					<button
						type="button"
						onClick={() => onPageChange(page - 1)}
						disabled={isFetching}
						aria-label="Previous page"
						className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-medium text-white/75 transition hover:bg-white/6 disabled:cursor-not-allowed disabled:opacity-35"
					>
						<FiArrowLeft />
						Previous
					</button>
				)}
				{page < totalPages && (
					<button
						type="button"
						onClick={() => onPageChange(page + 1)}
						disabled={isFetching}
						aria-label="Next page"
						className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-medium text-white/75 transition hover:bg-white/6 disabled:cursor-not-allowed disabled:opacity-35"
					>
						Next
						<FiArrowRight />
					</button>
				)}
			</div>
		</nav>
	);
};

export default PaginationControls;
