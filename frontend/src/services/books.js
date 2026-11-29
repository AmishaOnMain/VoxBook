import { apiRequest, uploadWithProgress } from "./api";

export const booksService = {
  list({ search = "", status = "all", sort = "recent" } = {}) {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (status && status !== "all") params.set("status", status);
    if (sort) params.set("sort", sort);
    const qs = params.toString();
    return apiRequest(`/books${qs ? `?${qs}` : ""}`);
  },
  get(bookId) {
    return apiRequest(`/books/${bookId}`);
  },
  update(bookId, payload) {
    return apiRequest(`/books/${bookId}`, {
      method: "PATCH",
      body: payload,
    });
  },
  remove(bookId) {
    return apiRequest(`/books/${bookId}`, {
      method: "DELETE",
    });
  },
  upload(file, onProgress) {
    const formData = new FormData();
    formData.append("file", file);
    return uploadWithProgress("/upload", formData, onProgress);
  },
  process(bookId) {
    return apiRequest(`/books/${bookId}/process`, {
      method: "POST",
    });
  },
  getChapters(bookId) {
    return apiRequest(`/books/${bookId}/chapters`);
  },
  getChapter(bookId, chapterId) {
    return apiRequest(`/books/${bookId}/chapters/${chapterId}`);
  },
  updateChapter(bookId, chapterId, payload) {
    return apiRequest(`/books/${bookId}/chapters/${chapterId}`, {
      method: "PATCH",
      body: payload,
    });
  },
  prepareNarration(bookId, payload) {
    return apiRequest(`/books/${bookId}/prepare-narration`, {
      method: "POST",
      body: payload,
    });
  },
  getNarrationPreview(bookId) {
    return apiRequest(`/books/${bookId}/narration-preview`);
  },
};
