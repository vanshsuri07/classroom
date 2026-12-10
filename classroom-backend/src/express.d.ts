import type { UserRoles } from './type.js';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id?: string;
        role?: UserRoles;
      };
    }
  }
}

export {};
