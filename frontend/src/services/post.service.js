import api from "../lib/axios";

export const createPost = async (formData) => {
	const response = await api.post(
		"/posts/create",
		formData
	);

	return response.data;
};
export const getFeed = async (page = 1, limit = 10) => {
	const response = await api.get("/posts/feed", {
		params: {
			page,
			limit,
		},
	});

	return response.data;
};
export const getUserPosts = async (
	username,
	page = 1,
	limit = 10
) => {
	const response = await api.get(
		`/posts/user/${username}`,
		{
			params: {
				page,
				limit,
			},
		}
	);
	return response.data;
};
export const getUserLikedPosts = async (
	username,
	page = 1,
	limit = 10
) => {
	const response = await api.get(
		`/posts/user/${username}/liked`,
		{
			params: {
				page,
				limit,
			},
		}
	);
	return response.data;
};
export const deletePost = async (postId) => {
	const response = await api.delete(`/posts/${postId}`);

	return response.data;
};
export const toggleLike = async (postId) => {
	const response = await api.post(`/posts/${postId}/like`);

	return response.data;
};
export const repostPost = async (postId) => {
	const response = await api.post(`/posts/${postId}/repost`);
	return response.data;
};
export const unrepostPost = async (postId) => {
	const response = await api.delete(`/posts/${postId}/repost`);
	return response.data;
};
export const favoritePost = async (postId) => {
	const response = await api.put(`/posts/${postId}/favorite`);

	return response.data;
};
export const unfavoritePost = async (postId) => {
	const response = await api.delete(`/posts/${postId}/favorite`);

	return response.data;
};
export const getFavoritePosts = async (page = 1, limit = 10) => {
	const response = await api.get("/posts/favorites", {
		params: { page, limit },
	});

	return response.data;
};