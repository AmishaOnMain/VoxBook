import { apiRequest } from "./api";

export const authService = {
  register(payload) {
    return apiRequest("/auth/register", {
      method: "POST",
      body: payload,
      skipAuthEvent: true,
    });
  },
  login(payload) {
    return apiRequest("/auth/login", {
      method: "POST",
      body: payload,
      skipAuthEvent: true,
    });
  },
  logout() {
    return apiRequest("/auth/logout", {
      method: "POST",
      skipAuthEvent: true,
    });
  },
  me() {
    return apiRequest("/auth/me", { skipAuthEvent: true });
  },
  updateProfile(payload) {
    return apiRequest("/auth/profile", {
      method: "PUT",
      body: payload,
    });
  },
  changePassword(payload) {
    return apiRequest("/auth/change-password", {
      method: "POST",
      body: payload,
    });
  },
  deleteAccount(password) {
    return apiRequest("/auth/account", {
      method: "DELETE",
      body: { password },
    });
  },
};
