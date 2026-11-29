const API_BASE = "/api";

export function getCookie(name) {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest(path, options = {}) {
  const {
    method = "GET",
    body = null,
    headers = {},
    skipAuthEvent = false,
  } = options;

  const finalHeaders = { ...headers };
  let finalBody = body;

  if (body && !(body instanceof FormData) && typeof body === "object") {
    finalHeaders["Content-Type"] = "application/json";
    finalBody = JSON.stringify(body);
  }

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase())) {
    const csrf = getCookie("voxbook_csrf");
    if (csrf) {
      finalHeaders["X-CSRF-Token"] = csrf;
    }
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: finalHeaders,
    body: finalBody,
    credentials: "include",
  });

  if (response.status === 401 && !skipAuthEvent) {
    window.dispatchEvent(new CustomEvent("voxbook:unauthorized"));
  }

  const contentType = response.headers.get("content-type") || "";
  let data = null;
  if (contentType.includes("application/json")) {
    data = await response.json().catch(() => null);
  }

  if (!response.ok) {
    let message = "Request failed.";
    if (data?.detail) {
      if (typeof data.detail === "string") {
        message = data.detail;
      } else if (Array.isArray(data.detail) && data.detail[0]?.msg) {
        message = data.detail[0].msg;
      }
    }
    throw new ApiError(message, response.status, data);
  }

  return data;
}

export function uploadWithProgress(path, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}${path}`);
    xhr.withCredentials = true;

    const csrf = getCookie("voxbook_csrf");
    if (csrf) {
      xhr.setRequestHeader("X-CSRF-Token", csrf);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === "function") {
        const pct = Math.round((event.loaded / event.total) * 100);
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }
      if (xhr.status === 401) {
        window.dispatchEvent(new CustomEvent("voxbook:unauthorized"));
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
      } else {
        const msg =
          typeof data?.detail === "string"
            ? data.detail
            : "Upload failed. Please verify the file and try again.";
        reject(new ApiError(msg, xhr.status, data));
      }
    };

    xhr.onerror = () => {
      reject(new ApiError("Network error occurred while uploading the file.", 0));
    };

    xhr.send(formData);
  });
}
