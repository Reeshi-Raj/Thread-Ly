import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";

import CreatePost from "../components/CreatePost";
import PaginationControls from "../components/PaginationControls";
import PostCard from "../components/PostCard";
import { getFeed } from "../services/post.service";

const PAGE_SIZE = 10;

const Home = () => {
	const [searchParams] = useSearchParams();
	const targetPostId = searchParams.get("post");
	const targetCommentId = searchParams.get("comment");
	const [page, setPage] = useState(1);

	const {
		data,
		isLoading,
		isError,
		isFetching,
		error,
	} = useQuery({
		queryKey: ["feed", page],
		queryFn: () => getFeed(page, PAGE_SIZE),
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
					<h1 className="text-xl font-semibold">
						Home
					</h1>
				</div>

				<div className="px-4 py-10 text-center text-sm text-white/50">
					Loading your feed...
				</div>
			</section>
		);
	}

	if (isError) {
		return (
			<section className="mx-auto w-full max-w-2xl">
				<div className="border-b border-white/10 px-4 py-5">
					<h1 className="text-xl font-semibold">
						Home
					</h1>
				</div>

				<div className="px-4 py-10 text-center">
					<p className="text-sm text-red-400">
						{error?.response?.data?.message ||
							"Failed to load feed"}
					</p>
				</div>
			</section>
		);
	}

	return (
		<section className="mx-auto w-full max-w-2xl">
			{/* Header */}
			<div className="border-b border-white/10 px-4 py-5">
				<h1 className="text-xl font-semibold">
					Home
				</h1>
			</div>

			{/* Create Post */}
			<CreatePost />

			{/* Feed */}
			{posts.length === 0 ? (
				<div className="px-4 py-16 text-center">
					<p className="text-white/60">
						Your feed is empty.
					</p>

					<p className="mt-1 text-sm text-white/30">
						Follow people or create a post to
						get started.
					</p>
				</div>
			) : (
				posts.map((post) => (
					<PostCard
						key={post._id}
						post={post}
						targetPostId={targetPostId}
						targetCommentId={targetCommentId}
					/>
				))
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

export default Home;