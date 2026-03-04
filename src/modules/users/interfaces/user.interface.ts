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

export interface IUser {
	id: string;
	email: string;
	fullName: string;
	roles?: Role[];
}