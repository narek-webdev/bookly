import bcrypt from "bcrypt";
import type { IPasswordHasher } from "../../core/interfaces/IPasswordHasher.js";

export class BcryptPasswordHasher implements IPasswordHasher {
  async hash(password: string): Promise<string> {
    if (Buffer.byteLength(password, "utf8") > 72) {
      throw new RangeError("Password exceeds bcrypt's 72-byte limit.");
    }
    return bcrypt.hash(password, 12);
  }

  async compare(password: string, hash: string): Promise<boolean> {
    return Buffer.byteLength(password, "utf8") <= 72 && bcrypt.compare(password, hash);
  }
}
