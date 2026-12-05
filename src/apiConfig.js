const rawApiOrigin = import.meta?.env?.VITE_API_URL?.trim();

export const API_BASE_URL = rawApiOrigin
  ? `${rawApiOrigin.replace(/\/+$/, '')}/api`
  : '/api';

export function apiUrl(path = '') {
  if (!path) return API_BASE_URL;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}
