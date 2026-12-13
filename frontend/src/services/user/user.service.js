import { apiClient } from "../core/api.client";

async function getUserDetail(userId) {
  let response = await apiClient.get(`/api/users/${userId}`);
  return response.data.data;
}

export { getUserDetail };
