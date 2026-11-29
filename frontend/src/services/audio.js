import { apiRequest } from "./api";

export const audioService = {
  listVoices(locale = "") {
    const qs = locale ? `?locale=${encodeURIComponent(locale)}` : "";
    return apiRequest(`/audio/voices${qs}`);
  },
  generateAudio(bookId, payload) {
    return apiRequest(`/books/${bookId}/generate-audio`, {
      method: "POST",
      body: payload,
    });
  },
  getJob(jobId) {
    return apiRequest(`/jobs/${jobId}`);
  },
  retryJob(jobId) {
    return apiRequest(`/jobs/${jobId}/retry`, {
      method: "POST",
    });
  },
  getChapterAudioUrl(bookId, chapterId) {
    return `/api/books/${bookId}/chapters/${chapterId}/audio`;
  },
};
