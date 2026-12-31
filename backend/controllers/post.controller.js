import mongoose from "mongoose";
import Post from "../models/post.model.js";
import User from "../models/user.model.js";
import Favorite from "../models/favorite.model.js";
import uploadToCloudinary from "../utils/uploadToCloudinary.js";
import deleteFromCloudinary from "../utils/deleteFromCloudinary.js";
import { createNotification } from "../utils/createNotification.js";

const addFavoriteStatus = async (posts, userId) => {
	const favoritePostIds = await Favorite.find({
		user: userId,
		post: {
			$in: posts.map((post) =>
				post.repostOf?._id || post._id
			),
		},
	}).distinct("post");
	const favoriteIdSet = new Set(
		favoritePostIds.map((postId) => postId.toString())
	);

	return posts.map((post) => {
		const postObject = post.toObject();
		const sourcePostId = post.repostOf?._id || post._id;

		if (post.repostOf) {
			postObject.repostOf = {
				...post.repostOf.toObject(),
				isFavorited: favoriteIdSet.has(
					sourcePostId.toString()
				),
			};
		} else {
			postObject.isFavorited = favoriteIdSet.has(
				sourcePostId.toString()
			);
		}

		return postObject;
	});
};

const addRepostStatus = async (posts, userId) => {
	const originalPostIds = posts.map(
		(post) => post.repostOf?._id || post._id
	);
	const repostedPostIds = await Post.find({
		user: userId,
		repostOf: { $in: originalPostIds },
	}).distinct("repostOf");
	const repostedPostIdSet = new Set(
		repostedPostIds.map((postId) => postId.toString())
	);

	return posts.map((post) => {
		const sourcePostId = post.repostOf?._id || post._id;
		const isReposted = repostedPostIdSet.has(
			sourcePostId.toString()
	 );

		if (post.repostOf) {
			return {
				...post,
				repostOf: {
					...post.repostOf,
					isReposted,
				},
			};
		}

		return {
			...post,
			isReposted,
		};
	});
};

const withPostInteractionStatus = async (posts, userId) => {
	const postsWithFavoriteStatus = await addFavoriteStatus(
		posts,
		userId
	);
	return addRepostStatus(postsWithFavoriteStatus, userId);
};

const canViewProfilePosts = (viewerId, profileUser) =>
	viewerId?.toString() === profileUser._id.toString() ||
	(!profileUser.isPrivate &&
		!profileUser.blockedUsers.some(
			(blockedUserId) =>
				blockedUserId.toString() === viewerId?.toString()
		));

export const createPost = async (req, res) => {
	let uploadedImage = null;

	try {
		const { text } = req.body;

		// A post must contain either text or an image
		if (!text?.trim() && !req.file) {
			return res.status(400).json({
				success: false,
				message: "Post must contain text or an image",
			});
		}

		// Upload image if provided
		if (req.file) {
			uploadedImage = await uploadToCloudinary(
				req.file.buffer,
				"threadshub/posts"
			);
		}

		// Create post in MongoDB
		const post = await Post.create({
			user: req.user._id,
			text: text?.trim() || "",
			image: req.file
				? {
						url: uploadedImage.secure_url,
						publicId: uploadedImage.public_id,
				  }
				: {
						url: "",
						publicId: "",
				  },
		});

		return res.status(201).json({
			success: true,
			message: "Post created successfully",
			post,
		});
	} catch (error) {
		console.error("Create Post Error:", error.message);

		// Cleanup Cloudinary image if MongoDB operation failed
		if (uploadedImage?.public_id) {
			try {
				await deleteFromCloudinary(
					uploadedImage.public_id
				);
			} catch (deleteError) {
				console.error(
					"Failed to cleanup Cloudinary image:",
					deleteError.message
				);
			}
		}

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	}
};
export const getFeed = async (req, res) => {
	try {
		const page = Math.max(parseInt(req.query.page) || 1, 1);
		const limit = Math.min(
			Math.max(parseInt(req.query.limit) || 10, 1),
			50
		);

		const skip = (page - 1) * limit;
        
        // currentUser ke following list ko fetch karna
		const currentUser = await User.findById(req.user._id).select(
			"following"
		);

		if (!currentUser) {
			return res.status(404).json({
				success: false,
				message: "User not found",
			});
		}

		// Include current user's own posts in the feed
		const userIds = [
			currentUser._id,
			...currentUser.following,
		];

		const posts = await Post.find({
			user: { $in: userIds },
		})
			.populate(
				"user",
				"name username profilePic.url"
			)
			.populate({
				path: "repostOf",
				populate: {
					path: "user",
					select: "name username profilePic.url",
				},
			})
			.sort({ createdAt: -1 })
			.skip(skip)
			.limit(limit);
		const postsWithInteractionStatus = await withPostInteractionStatus(
			posts,
			req.user._id
		);

		const totalPosts = await Post.countDocuments({
			user: { $in: userIds },
		});

		const hasMore = skip + posts.length < totalPosts;

		return res.status(200).json({
			success: true,
			posts: postsWithInteractionStatus,
			pagination: {
				page,
				limit,
				totalPosts,
				hasMore,
			},
		});
	} catch (error) {
		console.error("Get Feed Error:", error.message);

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	}
};
export const getUserPosts = async (req, res) => {
	try {
		const { username } = req.params;

		const page = Math.max(parseInt(req.query.page) || 1, 1);
		const limit = Math.min(
			Math.max(parseInt(req.query.limit) || 10, 1),
			50
		);

		const skip = (page - 1) * limit;

		const user = await User.findOne({ username }).select(
			"_id isPrivate blockedUsers"
		);

		if (!user) {
			return res.status(404).json({
				success: false,
				message: "User not found",
			});
		}

		if (!canViewProfilePosts(req.user._id, user)) {
			return res.status(403).json({
				success: false,
				message: "This profile is private",
				isPrivate: true,
			});
		}

		const posts = await Post.find({
			user: user._id,
		})
			.populate(
				"user",
				"name username profilePic.url"
			)
			.populate({
				path: "repostOf",
				populate: {
					path: "user",
					select: "name username profilePic.url",
				},
			})
			.sort({ createdAt: -1 })
			.skip(skip)
			.limit(limit);
		const postsWithInteractionStatus = await withPostInteractionStatus(
			posts,
			req.user._id
		);

		const totalPosts = await Post.countDocuments({
			user: user._id,
		});

		const hasMore = skip + posts.length < totalPosts;

		return res.status(200).json({
			success: true,
			posts: postsWithInteractionStatus,
			pagination: {
				page,
				limit,
				totalPosts,
				hasMore,
			},
		});
	} catch (error) {
		console.error("Get User Posts Error:", error.message);

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	}
};

export const getUserLikedPosts = async (req, res) => {
	try {
		const { username } = req.params;
		const page = Math.max(parseInt(req.query.page) || 1, 1);
		const limit = Math.min(
			Math.max(parseInt(req.query.limit) || 10, 1),
			50
		);
		const skip = (page - 1) * limit;

		const user = await User.findOne({ username }).select(
			"_id isPrivate blockedUsers"
		);

		if (!user) {
			return res.status(404).json({
				success: false,
				message: "User not found",
			});
		}

		if (!canViewProfilePosts(req.user._id, user)) {
			return res.status(403).json({
				success: false,
				message: "This profile is private",
				isPrivate: true,
			});
		}

		const filter = {
			likes: user._id,
			isDeleted: { $ne: true },
		};
		const [posts, totalPosts] = await Promise.all([
			Post.find(filter)
				.populate(
					"user",
					"name username profilePic.url"
				)
				.sort({ createdAt: -1 })
				.skip(skip)
				.limit(limit),
			Post.countDocuments(filter),
		]);
		const postsWithFavoriteStatus = await addFavoriteStatus(
			posts,
			req.user._id
		);
		const postsWithInteractionStatus = await addRepostStatus(
			postsWithFavoriteStatus,
			req.user._id
		);

		return res.status(200).json({
			success: true,
			posts: postsWithInteractionStatus,
			pagination: {
				page,
				limit,
				totalPosts,
				hasMore: skip + posts.length < totalPosts,
			},
		});
	} catch (error) {
		console.error("Get User Liked Posts Error:", error.message);

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	}
};

export const getFavoritePosts = async (req, res) => {
	try {
		const page = Math.max(parseInt(req.query.page) || 1, 1);
		const limit = Math.min(
			Math.max(parseInt(req.query.limit) || 10, 1),
			50
		);
		const skip = (page - 1) * limit;

		const [favorites, totalPosts] = await Promise.all([
			Favorite.find({ user: req.user._id })
				.sort({ createdAt: -1, _id: -1 })
				.skip(skip)
				.limit(limit)
				.populate({
					path: "post",
					populate: {
						path: "user",
						select: "name username profilePic.url",
					},
				}),
			Favorite.countDocuments({ user: req.user._id }),
		]);

		const posts = favorites
			.filter((favorite) => favorite.post)
			.map((favorite) => ({
				...favorite.post.toObject(),
				isFavorited: true,
			}));
		const postsWithInteractionStatus = await addRepostStatus(
			posts,
			req.user._id
		);

		return res.status(200).json({
			success: true,
			posts: postsWithInteractionStatus,
			pagination: {
				page,
				limit,
				totalPosts,
				hasMore: skip + posts.length < totalPosts,
			},
		});
	} catch (error) {
		console.error("Get Favorite Posts Error:", error.message);

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	}
};
export const favoritePost = async (req, res) => {
	try {
		const { id } = req.params;

		if (!mongoose.Types.ObjectId.isValid(id)) {
			return res.status(400).json({
				success: false,
				message: "Invalid post ID",
			});
		}

		const requestedPost = await Post.findById(id).select(
			"_id repostOf"
		);
		const sourcePostId = requestedPost?.repostOf || requestedPost?._id;
		if (!requestedPost) {
			return res.status(404).json({
				success: false,
				message: "Post not found",
			});
		}

		await Favorite.updateOne(
			{ user: req.user._id, post: sourcePostId },
			{
				$setOnInsert: {
					user: req.user._id,
					post: sourcePostId,
				},
			},
			{ upsert: true }
		);

		return res.status(200).json({
			success: true,
			isFavorited: true,
		});
	} catch (error) {
		if (error.code === 11000) {
			return res.status(200).json({
				success: true,
				isFavorited: true,
			});
		}

		console.error("Favorite Post Error:", error.message);

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	}
};
export const unfavoritePost = async (req, res) => {
	try {
		const { id } = req.params;

		if (!mongoose.Types.ObjectId.isValid(id)) {
			return res.status(400).json({
				success: false,
				message: "Invalid post ID",
			});
		}

		const requestedPost = await Post.findById(id).select(
			"_id repostOf"
		);
		const sourcePostId = requestedPost?.repostOf || requestedPost?._id;

		if (!requestedPost) {
			return res.status(404).json({
				success: false,
				message: "Post not found",
			});
		}

		await Favorite.deleteOne({
			user: req.user._id,
			post: sourcePostId,
		});

		return res.status(200).json({
			success: true,
			isFavorited: false,
		});
	} catch (error) {
		console.error("Unfavorite Post Error:", error.message);

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	}
};
export const deletePost = async (req, res) => {
	const session = await mongoose.startSession();

	try {
		const { id } = req.params;

		if (!mongoose.Types.ObjectId.isValid(id)) {
			return res.status(400).json({
				success: false,
				message: "Invalid post ID",
			});
		}

		session.startTransaction();

		// Find post inside transaction
		const post = await Post.findById(id).session(session);

		if (!post) {
			await session.abortTransaction();

			return res.status(404).json({
				success: false,
				message: "Post not found",
			});
		}

		// Only post owner can delete the post
		if (
			post.user.toString() !==
			req.user._id.toString()
		) {
			await session.abortTransaction();

			return res.status(403).json({
				success: false,
				message:
					"You are not authorized to delete this post",
			});
		}

		// Soft delete the post
		await Post.findByIdAndUpdate(
			id,
			{
				$set: {
					isDeleted: true,
					text: "",
					"image.url": "",
					// retained publicID for potential cleanup in Cloudinary
				},
			},
			{ session }
		);

		// MongoDB work is complete
		await session.commitTransaction();

		// Delete image from Cloudinary after MongoDB commit
		if (post.image?.publicId) {
			try {
				await deleteFromCloudinary(
					post.image.publicId
				);
			} catch (cloudinaryError) {
				console.error(
					"Cloudinary Delete Error:",
					cloudinaryError.message
				);
			}
		}

		return res.status(200).json({
			success: true,
			message: "Post deleted successfully",
		});
	} catch (error) {
		await session.abortTransaction();

		console.error(
			"Delete Post Error:",
			error.message
		);

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	} finally {
		session.endSession();
	}
};

export const repostPost = async (req, res) => {
	const session = await mongoose.startSession();

	try {
		const { id } = req.params;
		const currentUserId = req.user._id;

		if (!mongoose.Types.ObjectId.isValid(id)) {
			return res.status(400).json({
				success: false,
				message: "Invalid post ID",
			});
		}

		session.startTransaction();

		const originalPost = await Post.findById(id).session(session);

		if (!originalPost) {
			await session.abortTransaction();
			return res.status(404).json({
				success: false,
				message: "Post not found",
			});
		}

		if (originalPost.isDeleted) {
			await session.abortTransaction();
			return res.status(400).json({
				success: false,
				message: "Cannot repost a deleted post",
			});
		}

		if (originalPost.repostOf) {
			await session.abortTransaction();
			return res.status(400).json({
				success: false,
				message: "Cannot repost a repost",
			});
		}

		const originalAuthor = await User.findById(
			originalPost.user
	 )
			.select("_id isPrivate blockedUsers")
			.session(session);

		if (!originalAuthor) {
			await session.abortTransaction();
			return res.status(404).json({
				success: false,
				message: "Original post author not found",
			});
		}

		const viewerIsAuthor =
			originalAuthor._id.toString() ===
			currentUserId.toString();
		const viewerIsBlocked =
			originalAuthor.blockedUsers.some(
				(blockedUserId) =>
					blockedUserId.toString() ===
					currentUserId.toString()
			);
		const viewerBlockedAuthor = req.user.blockedUsers.some(
			(blockedUserId) =>
				blockedUserId.toString() ===
				originalAuthor._id.toString()
		);

		if (
			(!viewerIsAuthor && originalAuthor.isPrivate) ||
			viewerIsBlocked ||
			viewerBlockedAuthor
		) {
			await session.abortTransaction();
			return res.status(403).json({
				success: false,
				message: "You cannot repost this post",
			});
		}

		const existingRepost = await Post.exists({
			user: currentUserId,
			repostOf: originalPost._id,
		}).session(session);

		if (existingRepost) {
			await session.abortTransaction();
			return res.status(409).json({
				success: false,
				message: "You have already reposted this post",
			});
		}

		const [repostWrapper] = await Post.create(
			[
				{
					user: currentUserId,
					repostOf: originalPost._id,
					text: "",
					image: {
						url: "",
						publicId: "",
					},
				},
			],
			{ session }
		);

		await Post.findByIdAndUpdate(
			originalPost._id,
			{ $inc: { repostCount: 1 } },
			{ session }
		);

		await session.commitTransaction();

		try {
			await createNotification({
				recipient: originalPost.user,
				sender: currentUserId,
				type: "REPOST",
				post: originalPost._id,
			});
		} catch (notificationError) {
			console.error(
				"Repost Notification Error:",
				notificationError.message
			);
		}

		return res.status(201).json({
			success: true,
			message: "Post reposted successfully",
			repost: repostWrapper,
		});
	} catch (error) {
		await session.abortTransaction();
		if (error.code === 11000) {
			return res.status(409).json({
				success: false,
				message: "You have already reposted this post",
			});
		}

		console.error("Repost Post Error:", error.message);
		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	} finally {
		session.endSession();
	}
};

export const unrepostPost = async (req, res) => {
	const session = await mongoose.startSession();

	try {
		const { id } = req.params;
		const currentUserId = req.user._id;

		if (!mongoose.Types.ObjectId.isValid(id)) {
			return res.status(400).json({
				success: false,
				message: "Invalid post ID",
			});
		}

		session.startTransaction();

		const repostWrapper = await Post.findOne({
			user: currentUserId,
			repostOf: id,
		}).session(session);

		if (!repostWrapper) {
			await session.abortTransaction();
			return res.status(404).json({
				success: false,
				message: "Repost not found",
			});
		}

		await Post.deleteOne({
			_id: repostWrapper._id,
		}).session(session);

		const originalPost = await Post.findById(id).session(session);
		if (originalPost) {
			await Post.updateOne(
				{
					_id: id,
					repostCount: { $gt: 0 },
				},
				{ $inc: { repostCount: -1 } },
				{ session }
			);
		}

		await session.commitTransaction();

		return res.status(200).json({
			success: true,
			message: "Repost removed successfully",
		});
	} catch (error) {
		await session.abortTransaction();
		console.error("Unrepost Post Error:", error.message);
		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	} finally {
		session.endSession();
	}
};

export const toggleLike = async (req, res) => {
	try {
		const { id } = req.params;

		const requestedPost = await Post.findById(id);
		const post = requestedPost?.repostOf
			? await Post.findById(requestedPost.repostOf)
			: requestedPost;

		if (!post) {
			return res.status(404).json({
				success: false,
				message: "Post not found",
			});
		}

		const userId = req.user._id;

		const alreadyLiked = post.likes.some(
			(id) => id.toString() === userId.toString()
		);

		if (alreadyLiked) {
			post.likes = post.likes.filter(
				(id) => id.toString() !== userId.toString()
			);
		} else {
			post.likes.push(userId);
		}

		await post.save();
		
		if (!alreadyLiked) {
		await createNotification({
			recipient: post.user,
			sender: userId,
			type: "LIKE",
			post: post._id,
		});
}

		return res.status(200).json({
			success: true,
			message: alreadyLiked
				? "Post unliked successfully"
				: "Post liked successfully",
			isLiked: !alreadyLiked,
			likesCount: post.likes.length,
		});
	} catch (error) {
		console.error("Toggle Like Error:", error.message);

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	}
};