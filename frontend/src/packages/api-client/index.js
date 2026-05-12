/**
 * packages/api-client
 * Thin axios wrapper. In a real MF setup, every remote consumes this
 * shared workspace package so cookies / auth headers are uniform.
 */
import axios from "axios";

const BASE = process.env.REACT_APP_BACKEND_URL;

const api = axios.create({
  baseURL: `${BASE}/api`,
  withCredentials: false,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("hr_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default api;
