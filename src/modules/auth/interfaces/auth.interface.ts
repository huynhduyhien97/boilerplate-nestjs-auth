export interface Permission {
	name: string;
	resource: string;
	action: string;
}

export interface Role {
	name: string;
	description: string;
	permissions: Permission[];
}

export interface User {
	id: string;
	email: string;
	fullName: string;
	roles: Role[];
}

export interface Token {
	opaqueToken: string;
	accessToken: string;
	refreshToken: string;
	expiresAt: string;
}

export interface LoginResponse {
  user: User;
  token: Token;
}
