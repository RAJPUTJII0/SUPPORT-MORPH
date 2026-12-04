import axios from "axios";

const apiBaseUrl = import.meta.env.DEV
  ? import.meta.env.VITE_API_URL || "http://localhost:5000/api"
  : "/api";

const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  timeout: 10000,
  headers: { Accept: "application/json" },
});

let csrfToken;

api.interceptors.request.use(async (config) => {
  const method = (config.method || "get").toLowerCase();
  if (["post", "put", "patch", "delete"].includes(method)) {
    if (!csrfToken) {
      const { data } = await api.get("/auth/csrf");
      csrfToken = data.csrfToken;
    }

    config.headers = {
      ...config.headers,
      "X-CSRF-Token": csrfToken,
    };
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config;
    const code = error.response?.data?.error?.code;

    if (
      request &&
      error.response?.status === 403 &&
      code === "CSRF_REJECTED" &&
      !request.csrfRetry
    ) {
      csrfToken = undefined;
      request.csrfRetry = true;
      return api(request);
    }

    return Promise.reject(error);
  }
);

export default api;
