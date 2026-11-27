import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import { getJwtSecret } from './env';

const SALT_ROUNDS = 10;

/** Server-side minimum length for all user-chosen passwords. */
export const MIN_PASSWORD_LENGTH = 12;

export interface JWTPayload {
  userId: string;
  email?: string;
}

export interface AuthRequest extends Request {
  /** Payload-style user (used by documents, sharing, analytics routes). */
  user?: JWTPayload;
  /** Convenience alias used by the reviews/AI routes. */
  userId?: string;
}

// Hash a password
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

// Compare password with hash. OAuth users have no password.
export async function comparePassword(password: string, hash?: string | null): Promise<boolean> {
  if (!hash) return false;
  return bcrypt.compare(password, hash);
}

// Generate JWT token
export function generateToken(payload: JWTPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '7d' });
}

// Verify JWT token
export function verifyToken(token: string): JWTPayload {
  return jwt.verify(token, getJwtSecret()) as JWTPayload;
}

// Middleware to authenticate requests
export function authenticateToken(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  try {
    const decoded = verifyToken(token);
    if (!decoded.userId) throw new Error('Invalid token payload');
    req.user = decoded;
    req.userId = decoded.userId;
    next();
  } catch {
    return res.status(403).json({ error: 'Invalid or expired token' });
  }
}
