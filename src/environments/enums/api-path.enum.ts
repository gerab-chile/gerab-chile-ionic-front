import { environment } from '../environment';

export const ApiPathEnum = {
  AUTH: environment.authApiUrl,
  OPERATIONS: environment.operationsApiUrl,
  API: environment.apiUrl,
} as const;

export type ApiPathEnum = (typeof ApiPathEnum)[keyof typeof ApiPathEnum];
