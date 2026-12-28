import mongoose from "mongoose";

const favoriteSchema = new mongoose.Schema(
	{
		user: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: true,
		},
		post: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "Post",
			required: true,
		},
	},
	{
		timestamps: true,
	}
);

favoriteSchema.index({ user: 1, post: 1 }, { unique: true });
favoriteSchema.index({ user: 1, createdAt: -1, _id: -1 });

const Favorite = mongoose.model("Favorite", favoriteSchema);

export default Favorite;
