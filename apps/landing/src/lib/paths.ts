/**
 * Path utilities for GitHub Pages deployment
 * Ensures all internal links include the base path correctly
 *
 * For this project deployed to GitHub Pages at https://aditya0850.github.io/Escrow_Bazaar/
 * The base path is always "/Escrow_Bazaar/"
 */

// Base path constant for GitHub Pages project site deployment
// This is hardcoded because the deployment target is fixed
const BASE_PATH = '/Escrow_Bazaar/';

/**
 * Get the base path for the current deployment
 */
export const getBasePath = (): string => BASE_PATH;

/**
 * Create a properly prefixed internal link
 * @param path - The internal path (e.g., "/login", "/marketplace")
 * @returns Full path with base prefix (e.g., "/Escrow_Bazaar/login")
 */
export const createInternalLink = (path: string): string => {
  const basePath = getBasePath();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (basePath === '/') return normalizedPath;
  const cleanPath = normalizedPath.startsWith('/') ? normalizedPath.slice(1) : normalizedPath;
  return `${basePath}${cleanPath}`;
};

/**
 * Create a properly prefixed asset link
 * @param path - The asset path (e.g., "/favicon.svg", "/_astro/style.css")
 * @returns Full asset path with base prefix
 */
export const createAssetLink = (path: string): string => {
  const basePath = getBasePath();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (basePath === '/') return normalizedPath;
  const cleanPath = normalizedPath.startsWith('/') ? normalizedPath.slice(1) : normalizedPath;
  return `${basePath}${cleanPath}`;
};

/**
 * Pre-defined internal links for the application
 */
export const ROUTES = {
  home: () => createInternalLink('/'),
  login: () => createInternalLink('/login'),
  marketplace: () => createInternalLink('/marketplace'),
  escrow: () => createInternalLink('/escrow'),
  verification: () => createInternalLink('/verification'),
  security: () => createInternalLink('/security'),
  pricing: () => createInternalLink('/#kt-pricing'),
  faq: () => createInternalLink('/#kt-faq'),
} as const;