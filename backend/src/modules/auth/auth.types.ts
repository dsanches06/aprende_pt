export type AuthUser = {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
  userType: "student" | "teacher";
  status: "active" | "inactive" | "suspended";
};

export type PublicTeacher = Pick<AuthUser, "id" | "name" | "email"> & {
  userType: "teacher";
};

export interface AuthRepository {
  findByEmail(email: string): Promise<AuthUser | null>;
  findById(id: number): Promise<AuthUser | null>;
}
