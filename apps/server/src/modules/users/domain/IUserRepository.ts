import type { CreateUserData, User, UserCredentials } from "./User.js";

export interface IUserRepository {
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<UserCredentials | null>;
  create(data: CreateUserData): Promise<User>;
}
