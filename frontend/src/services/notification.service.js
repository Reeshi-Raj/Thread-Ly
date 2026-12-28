import api from "../lib/axios";

export const getNotifications = async (page = 1, limit = 20) => {
	const response = await api.get("/notifications", {
		params: { page, limit },
	});

	return response.data;
};
export const markNotificationAsRead = async (notificationId) => {
	const response = await api.patch(
		`/notifications/${notificationId}/read`
	);

	return response.data;
};