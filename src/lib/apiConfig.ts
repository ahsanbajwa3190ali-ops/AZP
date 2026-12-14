export const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}

export const MODULE_URLS = {
  website: (import.meta.env.VITE_WEBSITE_URL as string | undefined) || '/',
  studio: (import.meta.env.VITE_STUDIO_URL as string | undefined) || '/studio/',
  admin: (import.meta.env.VITE_ADMIN_URL as string | undefined) || '/admin/',
};
