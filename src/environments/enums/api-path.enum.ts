import { environment } from '../environment';

export const ApiPathEnum = {
  AUTH: environment.authApiUrl,
  API: environment.apiUrl,
} as const;

export type ApiPathEnum = (typeof ApiPathEnum)[keyof typeof ApiPathEnum];
