/**
 * Real tests for the shared authentication module (lib/auth.ts).
 */
import { hashPassword, comparePassword, generateToken, verifyToken, authenticateToken } from '../lib/auth';
import { authenticateToken as middlewareAuthenticateToken } from '../middleware/auth';
import { getJwtSecret } from '../lib/env';

describe('lib/auth', () => {
  describe('password hashing', () => {
    it('hashes a password and verifies it with comparePassword', async () => {
      const hash = await hashPassword('correct horse battery staple');
      expect(hash).not.toBe('correct horse battery staple');
      await expect(comparePassword('correct horse battery staple', hash)).resolves.toBe(true);
      await expect(comparePassword('wrong password', hash)).resolves.toBe(false);
    });

    it('returns false for OAuth users with no password', async () => {
      await expect(comparePassword('anything', null)).resolves.toBe(false);
      await expect(comparePassword('anything', undefined)).resolves.toBe(false);
    });
  });

  describe('JWT tokens', () => {
    it('round-trips the canonical payload', () => {
      const token = generateToken({ userId: 'user-1', email: 'test@example.com' });
      const payload = verifyToken(token);
      expect(payload.userId).toBe('user-1');
      expect(payload.email).toBe('test@example.com');
    });

    it('uses the configured JWT secret', () => {
      expect(getJwtSecret()).toBe(process.env.JWT_SECRET);
      const token = generateToken({ userId: 'user-2' });
      const payload = verifyToken(token);
      expect(payload.userId).toBe('user-2');
    });

    it('rejects tampered tokens', () => {
      const token = generateToken({ userId: 'user-3' });
      expect(() => verifyToken(`${token}tampered`)).toThrow();
    });
  });

  describe('authenticateToken middleware', () => {
    const makeRes = () => {
      const res: any = {};
      res.status = jest.fn().mockReturnValue(res);
      res.json = jest.fn().mockReturnValue(res);
      return res;
    };

    it('sets both req.user and req.userId for a valid token', () => {
      const token = generateToken({ userId: 'user-4', email: 'a@b.com' });
      const req: any = { headers: { authorization: `Bearer ${token}` } };
      const res = makeRes();
      const next = jest.fn();

      authenticateToken(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(req.userId).toBe('user-4');
      expect(req.user).toMatchObject({ userId: 'user-4', email: 'a@b.com' });
    });

    it('returns 401 without a token', () => {
      const req: any = { headers: {} };
      const res = makeRes();
      const next = jest.fn();

      authenticateToken(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });

    it('returns 403 for an invalid token', () => {
      const req: any = { headers: { authorization: 'Bearer invalid.token.value' } };
      const res = makeRes();
      const next = jest.fn();

      authenticateToken(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });

    it('middleware wrapper uses the same token format', () => {
      const token = generateToken({ userId: 'user-5' });
      const req: any = { headers: { authorization: `Bearer ${token}` } };
      const res = makeRes();
      const next = jest.fn();

      middlewareAuthenticateToken(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(req.user?.userId).toBe('user-5');
      expect(req.userId).toBe('user-5');
    });
  });
});
