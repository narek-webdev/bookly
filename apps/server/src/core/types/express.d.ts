import type { UserDTO } from "@bookly/shared";

declare global {
  namespace Express {
    interface Request {
      authUser?: UserDTO;
    }
  }
}
