import { apiRequest } from "./api";

export const progressService = {
  getBookProgress(bookId) {
    return apiRequest(`/books/${bookId}/progress`);
  },
  updateBookProgress(bookId, payload) {
    return apiRequest(`/books/${bookId}/progress`, {
      method: "PUT",
      body: payload,
    });
  },
  getDashboardStats() {
    return apiRequest("/dashboard/stats");
  },
  getContinueListening() {
    return apiRequest("/dashboard/continue-listening");
  },
  getRecentlyAdded() {
    return apiRequest("/dashboard/recently-added");
  },
  getHistory() {
    return apiRequest("/dashboard/history");
  },
  getSettings() {
    return apiRequest("/settings");
  },
  updateSettings(payload) {
    return apiRequest("/settings", {
      method: "PUT",
      body: payload,
    });
  },
  getStorageInfo() {
    return apiRequest("/settings/storage");
  },
  deleteAllLibrary() {
    return apiRequest("/settings/library", {
      method: "DELETE",
    });
  },
};
