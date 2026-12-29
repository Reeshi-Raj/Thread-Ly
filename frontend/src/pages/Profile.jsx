import { useMutation,useQuery,useQueryClient, } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import toast from "react-hot-toast";

import { getUserProfile } from "../services/user.service";
import { getUserLikedPosts, getUserPosts } from "../services/post.service";
import { getMe } from "../services/auth.service";
import PostCard from "../components/PostCard";

import { useEffect, useState } from "react";
import EditProfileModal from "../components/EditProfileModal";
import PaginationControls from "../components/PaginationControls";
import { updateProfile, updatePassword } from "../services/user.service";
import { useNavigate } from "react-router-dom";
import {followUser,unfollowUser,blockUser,unblockUser} from "../services/user.service";

const PAGE_SIZE = 10;

const Profile = () => {
    const navigate = useNavigate();
	const { username } = useParams();
	const [isEditModalOpen, setIsEditModalOpen] = useState(false);
	const [postsPage, setPostsPage] = useState(1);
	const [activeTab, setActiveTab] = useState("posts");
    const queryClient = useQueryClient();
    const updateProfileMutation = useMutation({
	mutationFn: updateProfile,

	onSuccess: async (data) => {
		toast.success(
			data.message || "Profile updated successfully"
		);

		// Refresh current profile
		await queryClient.invalidateQueries({
			queryKey: ["profile", username],
		});

		// Refresh logged-in user
		await queryClient.invalidateQueries({
			queryKey: ["me"],
		});

		await queryClient.invalidateQueries({
			queryKey: ["userPosts", username],
		});
		await queryClient.invalidateQueries({
			queryKey: ["userLikedPosts", username],
		});
		queryClient.removeQueries({
			queryKey: ["userPosts", username],
		});
		queryClient.removeQueries({
			queryKey: ["userLikedPosts", username],
		});

		setIsEditModalOpen(false);

        navigate(`/profile/${data.user.username}`);
	},

	onError: (error) => {
		toast.error(
			error.response?.data?.message ||
				"Failed to update profile"
		);
	},
});

const updatePasswordMutation = useMutation({
	mutationFn: updatePassword,

	onSuccess: (data) => {
		toast.success(
			data.message || "Password updated successfully"
		);

		setIsEditModalOpen(false);
	},

	onError: (error) => {
		toast.error(
			error.response?.data?.message ||
				"Failed to update password"
		);
	},
});

const handleSaveProfile = ({
	formData,
	profilePic,
	passwordData,
	isPasswordChange,
}) => {
	// Handle password change
	if (isPasswordChange) {
		updatePasswordMutation.mutate(passwordData);
		return;
	}

	// Handle profile update
	const data = new FormData();

	data.append("name", formData.name);
	data.append("username", formData.username);
	data.append("bio", formData.bio);
	data.append("isPrivate", String(Boolean(formData.isPrivate)));

	if (profilePic) {
		data.append("profilePic", profilePic);
	}

	updateProfileMutation.mutate(data);
};

	const {
		data,
		isLoading,
		isError,
		error,
	} = useQuery({
		queryKey: ["profile", username],
		queryFn: () => getUserProfile(username),
		enabled: !!username,
	});

    const {
	    data: postsData,
	    isLoading: postsLoading,
	    isError: postsError,
	    isFetching: postsFetching,
    } = useQuery({
	    queryKey:
			activeTab === "posts"
				? ["userPosts", username, postsPage]
				: ["userLikedPosts", username, postsPage],
	    queryFn: () =>
			activeTab === "posts"
				? getUserPosts(username, postsPage, PAGE_SIZE)
				: getUserLikedPosts(username, postsPage, PAGE_SIZE),
	    enabled: !!username && Boolean(data?.user?.canViewPosts),
	    retry: (failureCount, error) =>
			error?.response?.status === 403 ? false : failureCount < 2,
    });

    const { data: meData } = useQuery({
	    queryKey: ["me"],
	    queryFn: getMe,
    });

    const posts = postsData?.posts || [];
	const postsPagination = postsData?.pagination;
	const totalPostPages = postsPagination
		? Math.max(1, Math.ceil(postsPagination.totalPosts / postsPagination.limit))
		: 0;
    const user = data?.user;
    const isOwnProfile = meData?.user?._id === user?._id;
	const canViewPosts = Boolean(user?.canViewPosts);

	useEffect(() => {
		setPostsPage(1);
		setActiveTab("posts");
	}, [username]);

	useEffect(() => {
		if (!canViewPosts) {
			setPostsPage(1);
			setActiveTab("posts");
		}
	}, [canViewPosts]);

	const handleTabChange = (tab) => {
		setActiveTab(tab);
		setPostsPage(1);
	};

	useEffect(() => {
		if (totalPostPages && postsPage > totalPostPages) {
			setPostsPage(totalPostPages);
		}
	}, [postsPage, totalPostPages]);

	const followMutation = useMutation({
	mutationFn: followUser,

	onSuccess: async (data) => {
		toast.success(
			data.message || "User followed successfully"
		);

		await queryClient.invalidateQueries({
			queryKey: ["profile", username],
		});
	},

	onError: (error) => {
		toast.error(
			error.response?.data?.message ||
				"Failed to follow user"
		);
	},
});

const unfollowMutation = useMutation({
	mutationFn: unfollowUser,

	onSuccess: async (data) => {
		toast.success(
			data.message || "User unfollowed successfully"
		);

		await queryClient.invalidateQueries({
			queryKey: ["profile", username],
		});
	},

	onError: (error) => {
		toast.error(
			error.response?.data?.message ||
				"Failed to unfollow user"
		);
	},
});

const blockMutation = useMutation({
	mutationFn: blockUser,

	onSuccess: async () => {
		toast.success("User blocked successfully");
		await queryClient.invalidateQueries({
			queryKey: ["profile", username],
		});
		await queryClient.invalidateQueries({
			queryKey: ["me"],
		});
		queryClient.removeQueries({
			queryKey: ["userPosts", username],
		});
		queryClient.removeQueries({
			queryKey: ["userLikedPosts", username],
		});
	},

	onError: (error) => {
		toast.error(
			error.response?.data?.message ||
				"Failed to block user"
		);
	},
});

const unblockMutation = useMutation({
	mutationFn: unblockUser,

	onSuccess: async () => {
		toast.success("User unblocked successfully");
		await queryClient.invalidateQueries({
			queryKey: ["profile", username],
		});
		await queryClient.invalidateQueries({
			queryKey: ["me"],
		});
	},

	onError: (error) => {
		toast.error(
			error.response?.data?.message ||
				"Failed to unblock user"
		);
	},
});

const handleFollowToggle = () => {
	if (user.isFollowing) {
		unfollowMutation.mutate(user._id);
	} else {
		followMutation.mutate(user._id);
	}
};
const isFollowPending =followMutation.isPending || unfollowMutation.isPending;
const isBlockPending =
	blockMutation.isPending || unblockMutation.isPending;

	if (isLoading) {
		return (
			<div className="p-6 text-center text-white/60">
				Loading profile...
			</div>
		);
	}

	if (isError) {
		return (
			<div className="p-6 text-center text-red-400">
				{error.response?.data?.message ||
					"Failed to load profile"}
			</div>
		);
	}

	return (
		<div className="mx-auto w-full max-w-2xl">
			<div className="border-b border-white/10 px-6 py-8">
				<div className="flex items-start justify-between">
					<div className="flex items-center gap-4">
						<div className="h-20 w-20 overflow-hidden rounded-full bg-white/10">
							{user.profilePic.url ? (
								<img
									src={user.profilePic.url}
									alt={user.username}
									className="h-full w-full object-cover"
								/>
							) : (
								<div className="flex h-full w-full items-center justify-center text-2xl font-semibold text-white/50">
									{user.name?.charAt(0)}
								</div>
							)}
						</div>

						<div>
							<h1 className="text-xl font-bold text-white">
								{user.name}
							</h1>

							<p className="text-sm text-white/50">
								@{user.username}
							</p>
						</div>
					</div>

					{isOwnProfile ? (
						<button
							type="button"
							onClick={() => setIsEditModalOpen(true)}
							className="rounded-full border border-white/20 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
						>
							Edit Profile
						</button>
					) : (
						<div className="flex gap-2">
						<button
							type="button"
							onClick={handleFollowToggle}
							disabled={
								isFollowPending ||
								isBlockPending ||
								user.isBlockedByUser ||
								user.isBlockedByMe
							}
							className={`rounded-full px-5 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
								user.isBlockedByUser
									? "border border-red-500/30 text-red-300"
									: user.isFollowing
									? "border border-white/20 text-white hover:bg-white/10"
									: "bg-white text-black hover:bg-white/90"
							}`}
						>
							{isFollowPending
								? "Loading..."
								: user.isBlockedByUser
									? "Blocked"
									: user.isFollowing
									? "Following"
									: "Follow"}
						</button>
						<button
							type="button"
							onClick={() =>
								user.isBlockedByMe
									? unblockMutation.mutate(user._id)
									: blockMutation.mutate(user._id)
							}
							disabled={isBlockPending}
							className="rounded-full border border-red-500/30 px-4 py-2 text-sm font-semibold text-red-300 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
						>
							{isBlockPending
								? "Loading..."
								: user.isBlockedByMe
									? "Unblock"
									: "Block"}
						</button>
						</div>
					)}
				</div>

				{user.bio && (
					<p className="mt-5 text-sm text-white/80">
						{user.bio}
					</p>
				)}

				<div className="mt-5 flex gap-6 text-sm">
					<span>
						<strong className="text-white">
							{user.followersCount}
						</strong>{" "}
						<span className="text-white/50">
							Followers
						</span>
					</span>

					<span>
						<strong className="text-white">
							{user.followingCount}
						</strong>{" "}
						<span className="text-white/50">
							Following
						</span>
					</span>
				</div>
			</div>
			{user.isBlockedByUser ? (
				<div className="px-6 py-16 text-center">
					<div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-red-500/20 bg-red-500/5 text-2xl text-red-300">
						🔒
					</div>
					<h2 className="mt-5 text-lg font-semibold text-white">
						You are blocked by this user
					</h2>
					<p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-white/50">
						You cannot view this user&apos;s posts or liked posts.
					</p>
				</div>
			) : canViewPosts ? (
			<div
				role="tablist"
				aria-label="Profile posts"
				className="flex border-b border-white/10"
			>
				<button
					type="button"
					role="tab"
					aria-selected={activeTab === "posts"}
					onClick={() => handleTabChange("posts")}
					className={`flex-1 px-4 py-3 text-sm font-semibold transition ${
						activeTab === "posts"
							? "border-b-2 border-white text-white"
							: "text-white/50 hover:text-white"
					}`}
				>
					Posts
				</button>
				<button
					type="button"
					role="tab"
					aria-selected={activeTab === "liked"}
					onClick={() => handleTabChange("liked")}
					className={`flex-1 px-4 py-3 text-sm font-semibold transition ${
						activeTab === "liked"
							? "border-b-2 border-white text-white"
							: "text-white/50 hover:text-white"
					}`}
				>
					Liked
				</button>
			</div>
			) : (
				<div className="px-6 py-16 text-center">
					<div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-white/10 bg-white/5 text-2xl text-white/70">
						🔒
					</div>
					<h2 className="mt-5 text-lg font-semibold text-white">
						This profile is private
					</h2>
					<p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-white/50">
						Posts and liked posts are only visible to the profile owner.
					</p>
				</div>
			)}
			{canViewPosts && (
            <div className="divide-y divide-white/10">
	{postsLoading && (
		<div className="p-6 text-center text-white/50">
			Loading posts...
		</div>
        
	)}

	{postsError && (
		<div className="p-6 text-center text-red-400">
			Failed to load posts
		</div>
	)}

	{!postsLoading &&
		!postsError &&
		posts.length === 0 && (
			<div className="p-6 text-center text-white/50">
				{activeTab === "liked"
					? "No liked posts yet."
					: "No posts yet."}
			</div>
		)}

	{posts.map((post) => (
		<PostCard key={post._id} post={post} />
	))}
</div>
			)}
			{canViewPosts && (
	<PaginationControls
		page={postsPage}
		totalPages={totalPostPages}
		isFetching={postsFetching}
		onPageChange={setPostsPage}
	/>
			)}
    <EditProfileModal
	    user={user}
	    isOpen={isEditModalOpen}
	    onClose={() => setIsEditModalOpen(false)}
	    onSave={handleSaveProfile}
	    isPending={updateProfileMutation.isPending || updatePasswordMutation.isPending}
    />
		</div>
	);
};

export default Profile;