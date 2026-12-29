import User from "../models/user.model.js";
import bcrypt from "bcryptjs";
import generateToken from "../utils/generateToken.js";
import uploadToCloudinary from "../utils/uploadToCloudinary.js";
import deleteFromCloudinary from "../utils/deleteFromCloudinary.js";
import mongoose from "mongoose";
import { createNotification } from "../utils/createNotification.js";

export const signupUser = async (req, res) => {
	try{
		const { name, username, email, password } = req.body;

	if (!name || !username || !email || !password) {
		return res.status(400).json({
			success: false,
			message: "Please fill all required fields",
		});
	}

	const existingUser = await User.findOne({
	$or: [{ email }, { username }],
    });

    if (existingUser) {
	    return res.status(400).json({
		    success: false,
		    message: "User already exists",
	    });
    }
	const salt = await bcrypt.genSalt(10);
	const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new User({
	    name,
	    username,
	    email,
	    password: hashedPassword,
    });
    await newUser.save();
	generateToken(newUser._id, res);

	return res.status(201).json({
	    success: true,
	    message: "User created successfully",
    });
	}catch (error){
		console.error("Signup Error:", error.message);

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	}
};

export const loginUser = async (req, res) => {
	try{
		const { email, password } = req.body;

	// Validation
	if (!email || !password) {
		return res.status(400).json({
			success: false,
			message: "Please provide email and password",
		});
	}

	// Find User
	const user = await User.findOne({ email });
	if (!user) {
		return res.status(400).json({
			success: false,
			message: "Invalid email or password",
		});
	}

	// Compare Password
	const isPasswordCorrect = await bcrypt.compare(
		password,
		user.password
    );

	// Generate Token
	if (!isPasswordCorrect) {
		return res.status(400).json({
			success: false,
			message: "Invalid email or password",
		});
	}
	generateToken(user._id, res);

	// Response
	return res.status(200).json({
		success: true,
		message: "Login successful",
	});
	}catch (error){
			console.error("Login Error:", error.message);

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	}
};

export const logoutUser = (req, res) => {
	res.cookie("jwt", "", {
		maxAge: 0,
		httpOnly: true,
		sameSite: "strict",
		secure: process.env.NODE_ENV === "production",
	});

	return res.status(200).json({
		success: true,
		message: "Logged out successfully",
	});
};
export const getMe = async (req, res) => {
	return res.status(200).json({
		success: true,
		user: req.user,
	});
};
export const searchUsers = async (req, res) => {
	try {
		const query = req.query.q?.trim();
		const page = Number.parseInt(req.query.page, 10) || 1;
		const requestedLimit = Number.parseInt(req.query.limit, 10) || 10;

		if (!query) {
			return res.status(400).json({
				success: false,
				message: "Please provide a username to search",
			});
		}

		if (query.length > 50 || page < 1) {
			return res.status(400).json({
				success: false,
				message: "Invalid search parameters",
			});
		}

		const limit = Math.min(Math.max(requestedLimit, 1), 25);
		const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const filter = {
			username: { $regex: escapedQuery, $options: "i" },
			_id: { $ne: req.user._id },
		};
		const [totalUsers, users] = await Promise.all([
			User.countDocuments(filter),
			User.find(filter)
				.select("name username profilePic followers")
				.sort({ username: 1 })
				.skip((page - 1) * limit)
				.limit(limit),
		]);

		return res.status(200).json({
			success: true,
			users: users.map((user) => ({
				_id: user._id,
				name: user.name,
				username: user.username,
				profilePic: {
					url: user.profilePic?.url || "",
				},
				isFollowing: user.followers.some((followerId) =>
					followerId.equals(req.user._id)
				),
			})),
			pagination: {
				page,
				limit,
				totalUsers,
				totalPages: Math.ceil(totalUsers / limit),
			},
		});
	} catch (error) {
		console.error("Search Users Error:", error.message);

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	}
};
export const getUserProfile = async (req, res) => {
	try {
		const { username } = req.params;

		const user = await User.findOne({ username }).select(
			"-password"
		);

		if (!user) {
			return res.status(404).json({
				success: false,
				message: "User not found",
			});
		}

		const currentUserId = req.user?._id;

		const isFollowing = currentUserId
			? user.followers.includes(currentUserId)
			: false;
		const isOwnProfile =
			currentUserId?.toString() === user._id.toString();
		const isBlockedByUser = currentUserId
			? user.blockedUsers.some((blockedUserId) =>
					blockedUserId.equals(currentUserId)
			  )
			: false;
		const isBlockedByMe = currentUserId
			? req.user.blockedUsers.some((blockedUserId) =>
					blockedUserId.equals(user._id)
			  )
			: false;
		const canViewPosts =
			isOwnProfile || (!user.isPrivate && !isBlockedByUser);

		return res.status(200).json({
			success: true,
			user: {
				_id: user._id,
				name: user.name,
				username: user.username,
				bio: user.bio,
				profilePic: {
					url: user.profilePic?.url || "",
				},
				followersCount: user.followers.length,
				followingCount: user.following.length,
				isFollowing,
				isPrivate: Boolean(user.isPrivate),
				isOwnProfile,
				canViewPosts,
				isBlockedByUser,
				isBlockedByMe,
			},
		});
	} catch (error) {
		console.error("Get User Profile Error:", error.message);

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	}
};
export const updateProfile = async (req, res) => {
	let uploadedImage = null;
	let oldProfilePic = null;

	try {
		const { name, username, bio, isPrivate } = req.body;

		const user = await User.findById(req.user._id);

		if (!user) {
			return res.status(404).json({
				success: false,
				message: "User not found",
			});
		}

		// Store old profile picture before making changes
		oldProfilePic = user.profilePic;

		// Check if new username is already taken
		if (username && username !== user.username) {
			const existingUser = await User.findOne({ username });

			if (existingUser) {
				return res.status(400).json({
					success: false,
					message: "Username is already taken",
				});
			}
		}

		// Update text fields
		if (name) user.name = name;
		if (username) user.username = username;
		if (bio) user.bio = bio;
		if (isPrivate !== undefined) {
			user.isPrivate = isPrivate === true || isPrivate === "true";
		}

		// Upload new profile picture if provided
		if (req.file) {
			const result = await uploadToCloudinary(
				req.file.buffer,
				"threadshub/profile-pictures"
			);

			// Keep track of newly uploaded image
			// so we can delete it if MongoDB save fails
			uploadedImage = result;

			user.profilePic = {
				url: result.secure_url,
				publicId: result.public_id,
			};
		}

		// Save updated user to MongoDB
		await user.save();

		// MongoDB save successful,
		// so now delete the old image from Cloudinary
		if (
			uploadedImage &&
			oldProfilePic?.publicId
		) {
			await deleteFromCloudinary(
				oldProfilePic.publicId
			);
		}

		return res.status(200).json({
			success: true,
			message: "Profile updated successfully",
			user: {
				_id: user._id,
				name: user.name,
				username: user.username,
				email: user.email,
				bio: user.bio,
				profilePic: user.profilePic,
				followers: user.followers,
				following: user.following,
				isPrivate: user.isPrivate,
			},
		});
	} catch (error) {
		console.error("Update Profile Error:", error.message);

		// If username duplicate reaches MongoDB unique index
		if (error.code === 11000) {
			return res.status(400).json({
				success: false,
				message: "Username is already taken",
			});
		}

		// If Cloudinary upload succeeded but MongoDB save failed,
		// delete the newly uploaded image to prevent orphaned files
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
export const updatePassword = async (req, res) => {
	try {
		const { currentPassword, newPassword, confirmPassword } = req.body;

		// Validation
		if (!currentPassword || !newPassword || !confirmPassword) {
			return res.status(400).json({
				success: false,
				message: "Please provide all password fields",
			});
		}

		if (newPassword !== confirmPassword) {
			return res.status(400).json({
				success: false,
				message: "New passwords do not match",
			});
		}

		if (newPassword.length < 6) {
			return res.status(400).json({
				success: false,
				message: "Password must be at least 6 characters",
			});
		}

		// Get user
		const user = await User.findById(req.user._id);

		if (!user) {
			return res.status(404).json({
				success: false,
				message: "User not found",
			});
		}

		// Verify current password
		const isPasswordCorrect = await bcrypt.compare(
			currentPassword,
			user.password
		);

		if (!isPasswordCorrect) {
			return res.status(400).json({
				success: false,
				message: "Current password is incorrect",
			});
		}

		// Hash new password
		const salt = await bcrypt.genSalt(10);
		const hashedPassword = await bcrypt.hash(newPassword, salt);

		// Update password
		user.password = hashedPassword;
		await user.save();

		return res.status(200).json({
			success: true,
			message: "Password updated successfully",
		});
	} catch (error) {
		console.error("Update Password Error:", error.message);

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	}
};
export const followUser = async (req, res) => {
	const session = await mongoose.startSession();

	try {
		const targetUserId = req.params.id;
		const currentUserId = req.user._id;

		// User cannot follow themselves
		if (currentUserId.toString() === targetUserId) {
			return res.status(400).json({
				success: false,
				message: "You cannot follow yourself",
			});
		}

		session.startTransaction();

		const userToFollow = await User.findById(targetUserId).session(
			session
		);

		if (!userToFollow) {
			await session.abortTransaction();

			return res.status(404).json({
				success: false,
				message: "User not found",
			});
		}

		if (
			userToFollow.blockedUsers.some((blockedUserId) =>
				blockedUserId.equals(currentUserId)
			)
		) {
			await session.abortTransaction();
			return res.status(403).json({
				success: false,
				message: "You are blocked by this user",
				isBlockedByUser: true,
			});
		}

		const currentUser = await User.findById(currentUserId).session(
			session
		);

		if (!currentUser) {
			await session.abortTransaction();

			return res.status(404).json({
				success: false,
				message: "Current user not found",
			});
		}

		if (
			currentUser.blockedUsers.some((blockedUserId) =>
				blockedUserId.equals(userToFollow._id)
			)
		) {
			await session.abortTransaction();
			return res.status(403).json({
				success: false,
				message: "Unblock this user before following",
				isBlockedByMe: true,
			});
		}

		// Check if already following
		if (currentUser.following.includes(userToFollow._id)) {
			await session.abortTransaction();

			return res.status(400).json({
				success: false,
				message: "You are already following this user",
			});
		}

		// Update both users
		currentUser.following.push(userToFollow._id);
		userToFollow.followers.push(currentUser._id);

		await currentUser.save({ session });
		await userToFollow.save({ session });

		await session.commitTransaction();

		await createNotification({
			recipient: userToFollow._id,
			sender: currentUser._id,
			type: "FOLLOW",
		});

		return res.status(200).json({
			success: true,
			message: "User followed successfully",
		});
	} catch (error) {
		await session.abortTransaction();

		console.error("Follow User Error:", error.message);

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	} finally {
		session.endSession();
	}
};
export const unfollowUser = async (req, res) => {
	const session = await mongoose.startSession();

	try {
		const targetUserId = req.params.id;
		const currentUserId = req.user._id;

		// User cannot unfollow themselves
		if (currentUserId.toString() === targetUserId) {
			return res.status(400).json({
				success: false,
				message: "You cannot unfollow yourself",
			});
		}

		session.startTransaction();

		const userToUnfollow = await User.findById(targetUserId).session(
			session
		);

		if (!userToUnfollow) {
			await session.abortTransaction();

			return res.status(404).json({
				success: false,
				message: "User not found",
			});
		}

		const currentUser = await User.findById(currentUserId).session(
			session
		);

		if (!currentUser) {
			await session.abortTransaction();

			return res.status(404).json({
				success: false,
				message: "Current user not found",
			});
		}

		// Check if currently following or not
		if (!currentUser.following.includes(userToUnfollow._id)) {
			await session.abortTransaction();

			return res.status(400).json({
				success: false,
				message: "You are not following this user",
			});
		}

		// Remove target user from following
		currentUser.following.pull(userToUnfollow._id);

		// Remove current user from target user's followers
		userToUnfollow.followers.pull(currentUser._id);

		await currentUser.save({ session });
		await userToUnfollow.save({ session });

		await session.commitTransaction();

		return res.status(200).json({
			success: true,
			message: "User unfollowed successfully",
		});
	} catch (error) {
		await session.abortTransaction();

		console.error("Unfollow User Error:", error.message);

		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	} finally {
		session.endSession();
	}
};

export const blockUser = async (req, res) => {
	const session = await mongoose.startSession();

	try {
		const targetUserId = req.params.id;
		const currentUserId = req.user._id;

		if (currentUserId.toString() === targetUserId) {
			return res.status(400).json({
				success: false,
				message: "You cannot block yourself",
			});
		}

		session.startTransaction();

		const [currentUser, targetUser] = await Promise.all([
			User.findById(currentUserId).session(session),
			User.findById(targetUserId).session(session),
		]);

		if (!targetUser) {
			await session.abortTransaction();
			return res.status(404).json({
				success: false,
				message: "User not found",
			});
		}

		if (!currentUser) {
			await session.abortTransaction();
			return res.status(404).json({
				success: false,
				message: "Current user not found",
			});
		}

		if (!currentUser.blockedUsers.includes(targetUser._id)) {
			currentUser.blockedUsers.push(targetUser._id);
		}

		currentUser.following.pull(targetUser._id);
		currentUser.followers.pull(targetUser._id);
		targetUser.followers.pull(currentUser._id);
		targetUser.following.pull(currentUser._id);

		await currentUser.save({ session });
		await targetUser.save({ session });

		await session.commitTransaction();

		return res.status(200).json({
			success: true,
			message: "User blocked successfully",
		});
	} catch (error) {
		await session.abortTransaction();
		console.error("Block User Error:", error.message);
		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	} finally {
		session.endSession();
	}
};

export const unblockUser = async (req, res) => {
	try {
		const targetUserId = req.params.id;
		const currentUserId = req.user._id;

		const currentUser = await User.findById(currentUserId);

		if (!currentUser) {
			return res.status(404).json({
				success: false,
				message: "Current user not found",
			});
		}

		currentUser.blockedUsers.pull(targetUserId);
		await currentUser.save();

		return res.status(200).json({
			success: true,
			message: "User unblocked successfully",
		});
	} catch (error) {
		console.error("Unblock User Error:", error.message);
		return res.status(500).json({
			success: false,
			message: "Internal Server Error",
		});
	}
};