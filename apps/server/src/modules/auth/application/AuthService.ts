import {
  normalizeEmail,
  UserRole,
  type LoginDTO,
  type RegisterDTO,
  type UserDTO,
} from "@bookly/shared";
import { ConflictError, UnauthorizedError } from "../../../core/errors/AppError.js";
import type { IPasswordHasher } from "../../../core/interfaces/IPasswordHasher.js";
import type { ITokenService } from "../../../core/interfaces/ITokenService.js";
import type { IUserRepository } from "../../users/domain/IUserRepository.js";
import type { User } from "../../users/domain/User.js";

function toUserDTO(user: User): UserDTO {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export class AuthService {
  constructor(
    private readonly users: IUserRepository,
    private readonly passwords: IPasswordHasher,
    private readonly tokens: ITokenService,
    private readonly dummyPasswordHash: string,
  ) {}

  async register({ firstName, lastName, email, password }: RegisterDTO): Promise<UserDTO> {
    const normalizedEmail = normalizeEmail(email);
    if (await this.users.findByEmail(normalizedEmail)) throw new ConflictError();

    const passwordHash = await this.passwords.hash(password);
    const user = await this.users.create({
      firstName,
      lastName,
      email: normalizedEmail,
      passwordHash,
      role: UserRole.CUSTOMER,
    });
    return toUserDTO(user);
  }

  async login({ email, password }: LoginDTO): Promise<{ token: string; user: UserDTO }> {
    const user = await this.users.findByEmail(normalizeEmail(email));
    const valid = await this.passwords.compare(
      password,
      user?.passwordHash ?? this.dummyPasswordHash,
    );
    if (!user || !valid) throw new UnauthorizedError("INVALID_CREDENTIALS");

    return {
      user: toUserDTO(user),
      token: this.tokens.sign({ id: user.id, role: user.role }),
    };
  }

  async currentUser(id: string): Promise<UserDTO> {
    const user = await this.users.findById(id);
    if (!user) throw new UnauthorizedError();
    return toUserDTO(user);
  }
}
