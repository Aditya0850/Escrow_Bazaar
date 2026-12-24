const getEnvBase = (): string => {
  const base = (import.meta as any).env?.BASE_URL || "/";
  return base.endsWith("/") ? base : `${base}/`;
};

export const getBasePath = (): string => getEnvBase();

export const createInternalLink = (path: string): string => {
  const basePath = getBasePath();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (basePath === "/") return normalizedPath;
  const cleanPath = normalizedPath.startsWith("/") ? normalizedPath.slice(1) : normalizedPath;
  return `${basePath}${cleanPath}`;
};

export const createAssetLink = createInternalLink;

export const ROUTES = {
  home: () => createInternalLink("/"),
  login: () => createInternalLink("/login"),
  marketplace: () => createInternalLink("/marketplace"),
  escrow: () => createInternalLink("/escrow"),
  verification: () => createInternalLink("/verification"),
  security: () => createInternalLink("/security"),
  clientDashboard: () => createInternalLink("/client/dashboard"),
  clientMarketplace: () => createInternalLink("/client/marketplace"),
  clientLogin: () => createInternalLink("/client/login"),
  pricing: () => createInternalLink("/#kt-pricing"),
  faq: () => createInternalLink("/#kt-faq"),
} as const;
