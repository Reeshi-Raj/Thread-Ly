import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import PaginationControls from "../components/PaginationControls";
import PostCard from "../components/PostCard";
import { getFavoritePosts } from "../services/post.service";

const PAGE_SIZE = 10;

const SavedPosts = () => {
	const [page, setPage] = useState(1);
	const {
		data,
		isLoading,
		isError,
		isFetching,
		error,
	} = useQuery({
		queryKey: ["savedPosts", page],
		queryFn: () => getFavoritePosts(page, PAGE_SIZE),
	});

	const posts = data?.posts || [];
	const pagination = data?.pagination;
	const totalPages = pagination
		? Math.max(1, Math.ceil(pagination.totalPosts / pagination.limit))
		: 0;

	useEffect(() => {
		if (totalPages && page > totalPages) {
			setPage(totalPages);
		}
	}, [page, totalPages]);

	if (isLoading) {
		return (
			<section className="mx-auto w-full max-w-2xl">
				<div className="border-b border-white/10 px-4 py-5">
					<h1 className="text-xl font-semibold">Saved posts</h1>
				</div>
				<p className="px-4 py-10 text-center text-sm text-white/50">
					Loading saved posts...
				</p>
			</section>
		);
	}

	if (isError) {
		return (
			<section className="mx-auto w-full max-w-2xl">
				<div className="border-b border-white/10 px-4 py-5">
					<h1 className="text-xl font-semibold">Saved posts</h1>
				</div>
				<p role="alert" className="px-4 py-10 text-center text-sm text-red-400">
					{error?.response?.data?.message || "Failed to load saved posts."}
				</p>
			</section>
		);
	}

	return (
		<section className="mx-auto w-full max-w-2xl">
			<div className="border-b border-white/10 px-4 py-5">
				<h1 className="text-xl font-semibold">Saved posts</h1>
			</div>

			{posts.length === 0 ? (
				<div className="px-4 py-16 text-center">
					<p className="text-white/60">You haven’t saved any posts yet.</p>
					<p className="mt-1 text-sm text-white/30">
						Use the bookmark button on a post to save it here.
					</p>
				</div>
			) : (
				posts.map((post) => <PostCard key={post._id} post={post} />)
			)}

			<PaginationControls
				page={page}
				totalPages={totalPages}
				isFetching={isFetching}
				onPageChange={setPage}
			/>
		</section>
	);
};

export default SavedPosts;
