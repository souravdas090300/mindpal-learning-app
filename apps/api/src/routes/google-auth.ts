/**
 * Google OAuth Routes
 *
 * Handles Google authentication for web and mobile.
 */

import express, { NextFunction, Request, Response } from 'express';
import { randomBytes } from 'crypto';
import passport from '../lib/passport';
import { generateToken } from '../lib/passport';
import { OAuth2Client } from 'google-auth-library';
import { prisma } from '../lib/prisma';
import { authLimiter } from '../middleware/rate-limit';

const router = express.Router();

router.use(authLimiter);

const STATE_COOKIE = 'mindpal_oauth_state';

const frontendUrl = () =>
  process.env.FRONTEND_URL || process.env.WEB_APP_URL || 'http://localhost:3000';

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/api/auth',
  maxAge: 10 * 60 * 1000,
};

/** Minimal cookie reader; no extra dependency needed for a single cookie. */
function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

const errorRedirect = (message: string) =>
  `${frontendUrl()}/auth/error?message=${encodeURIComponent(message)}`;

// Initiate Google OAuth with a per-request CSRF state stored in an HttpOnly cookie.
router.get('/google', (req: Request, res: Response, next: NextFunction) => {
  const state = randomBytes(32).toString('base64url');
  res.cookie(STATE_COOKIE, state, cookieOptions);
  passport.authenticate('google', {
    scope: ['profile', 'email'],
    session: false,
    state,
  })(req, res, next);
});

// Google OAuth callback: validate state before trusting the provider response.
router.get(
  '/google/callback',
  (req: Request, res: Response, next: NextFunction) => {
    const expected = readCookie(req.headers.cookie, STATE_COOKIE);
    const received = typeof req.query.state === 'string' ? req.query.state : '';
    res.clearCookie(STATE_COOKIE, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/auth',
    });

    if (!expected || !received || expected !== received) {
      return res.redirect(errorRedirect('Invalid OAuth state'));
    }
    next();
  },
  passport.authenticate('google', { session: false }),
  (req: Request, res: Response) => {
    try {
      const user = req.user as { id?: string; email?: string } | undefined;

      if (!user?.id) {
        return res.redirect(errorRedirect('Authentication failed'));
      }

      const token = generateToken(user.id, user.email || undefined);

      // The browser flow lands on the SPA callback. Mobile uses
      // /api/auth/google/mobile instead and receives JSON from there.
      return res.redirect(`${frontendUrl()}/auth/success?token=${encodeURIComponent(token)}`);
    } catch (error) {
      console.error('Google callback error:', error);
      return res.redirect(errorRedirect('Authentication failed'));
    }
  }
);

// Get Google OAuth URL for mobile. A random state is returned so the client can
// verify the value it receives back from the provider.
router.get('/google/url', (req: Request, res: Response) => {
  const clientId = process.env.GOOGLE_CLIENT_ID || '';
  const callbackUrl = process.env.GOOGLE_CALLBACK_URL || 'http://localhost:3001/api/auth/google/callback';
  const state = randomBytes(24).toString('base64url');

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
    `client_id=${encodeURIComponent(clientId)}&` +
    `redirect_uri=${encodeURIComponent(callbackUrl)}&` +
    `response_type=code&` +
    `scope=${encodeURIComponent('profile email')}&` +
    `access_type=offline&` +
    `state=${encodeURIComponent(state)}`;

  res.json({ authUrl, state });
});

// Mobile token verification endpoint
router.post('/google/mobile', async (req: Request, res: Response) => {
  try {
    const { idToken } = req.body ?? {};

    if (!idToken) {
      return res.status(400).json({ error: 'No ID token provided' });
    }

    const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
    const ticket = await client.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();

    if (!payload?.email || payload.email_verified !== true) {
      return res.status(401).json({ error: 'Google email is not verified' });
    }

    // Only link by the stable Google id. Never attach a Google identity to an
    // existing password account based on email alone (account-takeover vector).
    let user = await prisma.user.findUnique({ where: { googleId: payload.sub } });

    if (!user) {
      const existingByEmail = await prisma.user.findUnique({ where: { email: payload.email } });
      if (existingByEmail) {
        return res.status(409).json({
          error: 'An account with this email already exists. Sign in normally to link Google.',
        });
      }

      user = await prisma.user.create({
        data: {
          googleId: payload.sub,
          email: payload.email,
          name: payload.name || 'Google User',
          avatar: payload.picture,
          password: null,
        },
      });
    }

    const token = generateToken(user.id, user.email || undefined);

    return res.json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatar: user.avatar,
      },
    });
  } catch (error) {
    console.error('Google mobile auth error:', error);
    return res.status(401).json({ error: 'Google authentication failed' });
  }
});

export default router;
