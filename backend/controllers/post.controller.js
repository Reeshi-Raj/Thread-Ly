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
		post: { $in: posts.map((post) => post._id) },
	}).distinct("post");
	const favoriteIdSet = new Set(
		favoritePostIds.map((postId) => postId.toString())
	);

	return posts.map((post) => ({
		...post.toObject(),
		isFavorited: favoriteIdSet.has(post._id.toString()),
	}));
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
			.sort({ createdAt: -1 })
			.skip(skip)
			.limit(limit);
		const postsWithFavoriteStatus = await addFavoriteStatus(
			posts,
			req.user._id
		);

		const totalPosts = await Post.countDocuments({
			user: { $in: userIds },
		});

		const hasMore = skip + posts.length < totalPosts;

		return res.status(200).json({
			success: true,
			posts: postsWithFavoriteStatus,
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
			.sort({ createdAt: -1 })
			.skip(skip)
			.limit(limit);
		const postsWithFavoriteStatus = await addFavoriteStatus(
			posts,
			req.user._id
		);

		const totalPosts = await Post.countDocuments({
			user: user._id,
		});

		const hasMore = skip + posts.length < totalPosts;

		return res.status(200).json({
			success: true,
			posts: postsWithFavoriteStatus,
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

		return res.status(200).json({
			success: true,
			posts: postsWithFavoriteStatus,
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

		return res.status(200).json({
			success: true,
			posts,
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

		const postExists = await Post.exists({ _id: id });
		if (!postExists) {
			return res.status(404).json({
				success: false,
				message: "Post not found",
			});
		}

		await Favorite.updateOne(
			{ user: req.user._id, post: id },
			{ $setOnInsert: { user: req.user._id, post: id } },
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

		await Favorite.deleteOne({
			user: req.user._id,
			post: id,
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
export const toggleLike = async (req, res) => {
	try {
		const { id } = req.params;

		const post = await Post.findById(id);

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