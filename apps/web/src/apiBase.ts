// Vite's development server uses the local API; deployed builds use Render.
export const API_BASE = import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://localhost:4000' : 'https://campuscore-api1.onrender.com');
