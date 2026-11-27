/**
 * Express authentication middleware.
 *
 * Sets both `req.user` and `req.userId` so all route families share one
 * token format and one secret (see lib/auth.ts).
 */
import { Response, NextFunction } from 'express';
import { authenticateToken as verifyRequestToken, AuthRequest } from '../lib/auth';

export { AuthRequest };

// Backwards-compatible export name used by existing routes.
export const authenticateToken = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  verifyRequestToken(req, res, next);
};
