import express from "express";
import { signupUser, loginUser ,logoutUser,getMe,getUserProfile,searchUsers,updateProfile,updatePassword,followUser,unfollowUser,blockUser,unblockUser} from "../controllers/user.controller.js";
import protectRoute from "../middlewares/protectRoute.js";
import upload from "../config/multer.js";


const router = express.Router();

router.post("/signup", signupUser);
router.post("/login", loginUser);
router.post("/logout", logoutUser);
router.get("/me", protectRoute, getMe);
router.get("/search", protectRoute, searchUsers);
router.get("/profile/:username", protectRoute, getUserProfile);
router.put("/update",protectRoute,upload.single("profilePic"),updateProfile);
router.put("/update-password",protectRoute,updatePassword);
router.post("/follow/:id",protectRoute,followUser); 
router.post("/unfollow/:id",protectRoute,unfollowUser);
router.post("/block/:id", protectRoute, blockUser);
router.post("/unblock/:id", protectRoute, unblockUser);

export default router;