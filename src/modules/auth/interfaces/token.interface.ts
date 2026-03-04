export interface JwtPayload {
  sub: string;
  email: string;
  sessionId: string;
  jti: string;
  roles: string[];
  permissions: string[];
  iat?: number;
  exp?: number;
}

export interface AuthTokens {
  opaqueToken: string;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface IntrospectResult {
  active: boolean;
  jwt?: string;
}
