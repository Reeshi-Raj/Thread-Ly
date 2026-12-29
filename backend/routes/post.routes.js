import express from "express";
import {
	createPost,
	getFeed,
	getUserPosts,
	getUserLikedPosts,
	getFavoritePosts,
	favoritePost,
	unfavoritePost,
	deletePost,
	toggleLike,
} from "../controllers/post.controller.js";
import protectRoute from "../middlewares/protectRoute.js";
import upload from "../config/multer.js";

const router = express.Router();

router.post("/create",protectRoute,upload.single("image"),createPost);
router.get("/feed",protectRoute,getFeed);
router.get("/favorites",protectRoute,getFavoritePosts);
router.get("/user/:username/liked",protectRoute,getUserLikedPosts);
router.get("/user/:username",protectRoute,getUserPosts);
router.put("/:id/favorite",protectRoute,favoritePost);
router.delete("/:id/favorite",protectRoute,unfavoritePost);
router.delete("/:id",protectRoute,deletePost);
router.post("/:id/like",protectRoute,toggleLike);

export default router;