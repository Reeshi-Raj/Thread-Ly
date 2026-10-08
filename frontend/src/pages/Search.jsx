import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { FiArrowLeft, FiArrowRight, FiSearch, FiUsers } from "react-icons/fi";

import { followUser, searchUsers, unfollowUser } from "../services/user.service";

const PAGE_SIZE = 10;

const Search = () => {
	const [searchInput, setSearchInput] = useState("");
	const [searchQuery, setSearchQuery] = useState("");
	const [page, setPage] = useState(1);
	const queryClient = useQueryClient();

	useEffect(() => {
		const timeoutId = window.setTimeout(() => {
			setSearchQuery(searchInput.trim());
			setPage(1);
		}, 300);

		return () => window.clearTimeout(timeoutId);
	}, [searchInput]);

	const searchResult = useQuery({
		queryKey: ["userSearch", searchQuery, page],
		queryFn: () => searchUsers({ query: searchQuery, page, limit: PAGE_SIZE }),
		enabled: searchQuery.length > 0,
	});

	const followMutation = useMutation({
		mutationFn: followUser,
		onSuccess: async (data) => {
			toast.success(data.message || "User followed successfully");
			await queryClient.invalidateQueries({ queryKey: ["userSearch"] });
		},
		onError: (error) => {
			toast.error(error.response?.data?.message || "Failed to follow user");
		},
	});

	const unfollowMutation = useMutation({
		mutationFn: unfollowUser,
		onSuccess: async (data) => {
			toast.success(data.message || "User unfollowed successfully");
			await queryClient.invalidateQueries({ queryKey: ["userSearch"] });
		},
		onError: (error) => {
			toast.error(error.response?.data?.message || "Failed to unfollow user");
		},
	});

	const users = searchResult.data?.users || [];
	const pagination = searchResult.data?.pagination;
	const isFollowPending = followMutation.isPending || unfollowMutation.isPending;

	const handleFollowToggle = (user) => {
		if (user.isFollowing) {
			unfollowMutation.mutate(user._id);
		} else {
			followMutation.mutate(user._id);
		}
	};

	return (
		<section className="mx-auto min-h-[calc(100vh-4rem)] w-full max-w-2xl px-4 pb-28 pt-8 sm:px-6">
			<header className="mb-7">
				<p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-white/40">
					Community
				</p>
				<h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
					Find people
				</h1>
				<p className="mt-2 text-sm text-white/50">
					Search for people by their username.
				</p>
			</header>

			<label className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 shadow-[0_12px_35px_rgba(0,0,0,0.2)] transition focus-within:border-white/25 focus-within:bg-white/[0.06]">
				<FiSearch className="shrink-0 text-lg text-white/45" />
				<input
					type="search"
					value={searchInput}
					onChange={(event) => setSearchInput(event.target.value)}
					placeholder="Search usernames..."
					aria-label="Search usernames"
					className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/35"
				/>
				{searchInput && (
					<button
						type="button"
						onClick={() => setSearchInput("")}
						className="text-xs font-medium text-white/45 transition hover:text-white"
					>
						Clear
					</button>
				)}
			</label>

			<div className="mt-6 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]">
				{!searchQuery ? (
					<div className="flex flex-col items-center px-6 py-14 text-center">
						<div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-white/55">
							<FiUsers className="text-2xl" />
						</div>
						<h2 className="text-sm font-semibold text-white">Search the community</h2>
						<p className="mt-1 max-w-xs text-sm text-white/45">
							Type a username to find and follow people on Thread-Ly.
						</p>
					</div>
				) : searchResult.isLoading ? (
					<p className="px-6 py-12 text-center text-sm text-white/50">
						Searching users...
					</p>
				) : searchResult.isError ? (
					<p role="alert" className="px-6 py-12 text-center text-sm text-red-400">
						{searchResult.error.response?.data?.message || "Failed to search users."}
					</p>
				) : users.length === 0 ? (
					<div className="px-6 py-12 text-center">
						<p className="text-sm font-medium text-white">No users found</p>
						<p className="mt-1 text-sm text-white/45">
							Try another username or a shorter search.
						</p>
					</div>
				) : (
					<ul className="divide-y divide-white/[0.07]" aria-label="User search results">
						{users.map((user) => (
							<li key={user._id} className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5">
								<Link
									to={`/profile/${user.username}`}
									className="group flex min-w-0 items-center gap-3"
								>
									<div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-white/10 bg-white/[0.08]">
										{user.profilePic?.url ? (
											<img
												src={user.profilePic.url}
												alt={`${user.name}'s profile`}
												className="h-full w-full object-cover transition group-hover:scale-105"
											/>
										) : (
											<div className="flex h-full w-full items-center justify-center text-lg font-semibold text-white/65">
												{user.name?.charAt(0)?.toUpperCase() || user.username.charAt(0).toUpperCase()}
											</div>
										)}
									</div>
									<div className="min-w-0">
										<p className="truncate text-sm font-semibold text-white transition group-hover:text-white/80">
											{user.name}
										</p>
										<p className="truncate text-sm text-white/45">@{user.username}</p>
									</div>
								</Link>

								<button
									type="button"
									onClick={() => handleFollowToggle(user)}
									disabled={isFollowPending}
									className={`shrink-0 rounded-xl px-4 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
										user.isFollowing
											? "border border-white/15 bg-white/[0.04] text-white hover:bg-white/[0.09]"
											: "bg-white text-black hover:bg-white/85"
									}`}
								>
									{user.isFollowing ? "Following" : "Follow"}
								</button>
							</li>
						))}
					</ul>
				)}
			</div>

			{pagination?.totalPages > 1 && (
				<div className="mt-5 flex items-center justify-between">
					<p className="text-xs text-white/45">
						Page {pagination.page} of {pagination.totalPages}
						<span className="hidden sm:inline"> · {pagination.totalUsers} users</span>
					</p>
					<div className="flex gap-2">
						<button
							type="button"
							onClick={() => setPage((currentPage) => Math.max(1, currentPage - 1))}
							disabled={page <= 1 || searchResult.isFetching}
							className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-medium text-white/75 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-35"
						>
							<FiArrowLeft />
							Previous
						</button>
						<button
							type="button"
							onClick={() => setPage((currentPage) => currentPage + 1)}
							disabled={page >= pagination.totalPages || searchResult.isFetching}
							className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-medium text-white/75 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-35"
						>
							Next
							<FiArrowRight />
						</button>
					</div>
				</div>
			)}
		</section>
	);
};

export default Search;
