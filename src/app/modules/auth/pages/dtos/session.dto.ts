// Respuesta de POST /login/authenticate-user, /login/verify-email y /tenants (SessionResponseDto en el cliente generado).
import type { SessionResponseDto, SessionUserDataResponseDto } from 'src/app/core/api/auth';

export type SessionUserDataDto = Readonly<SessionUserDataResponseDto>;
export type SessionDto = Readonly<SessionResponseDto>;
