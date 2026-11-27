/**
 * Passport Authentication Configuration
 * 
 * Configures Google OAuth and JWT authentication strategies
 */

import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { Strategy as JwtStrategy, ExtractJwt } from 'passport-jwt';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { getJwtSecret } from './env';

const prisma = new PrismaClient();

// Helper function to generate JWT token (same format as email/password auth)
export const generateToken = (userId: string, email?: string): string => {
  return jwt.sign(
    { userId, email },
    getJwtSecret(),
    { expiresIn: '7d' }
  );
};

// Google OAuth Strategy
passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
      callbackURL: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:3001/api/auth/google/callback',
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const email = profile.emails?.[0]?.value;
        const profileData = profile._json as { email_verified?: boolean } | undefined;

        if (!email || profileData?.email_verified === false) {
          return done(new Error('A verified Google email is required'), undefined);
        }

        // Match only on the stable Google id. Automatic email-based linking
        // would let a Google account take over an existing password account.
        let user = await prisma.user.findUnique({ where: { googleId: profile.id } });

        if (!user) {
          const existingByEmail = await prisma.user.findUnique({ where: { email } });
          if (existingByEmail) {
            return done(
              new Error('An account with this email already exists. Sign in normally to link Google.'),
              undefined
            );
          }

          user = await prisma.user.create({
            data: {
              googleId: profile.id,
              email,
              name: profile.displayName,
              avatar: profile.photos?.[0]?.value,
              password: null, // No password for OAuth users
            },
          });
        }

        return done(null, user);
      } catch (error) {
        console.error('Google OAuth error:', error);
        return done(error as Error, undefined);
      }
    }
  )
);

// JWT Strategy for protecting routes
passport.use(
  new JwtStrategy(
    {
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: getJwtSecret(),
    },
    async (payload, done) => {
      try {
        const user = await prisma.user.findUnique({
          where: { id: payload.userId },
        });

        if (user) {
          return done(null, user);
        } else {
          return done(null, false);
        }
      } catch (error) {
        return done(error, false);
      }
    }
  )
);

// Serialize user for session
passport.serializeUser((user: any, done) => {
  done(null, user.id);
});

// Deserialize user from session
passport.deserializeUser(async (id: string, done) => {
  try {
    const user = await prisma.user.findUnique({ where: { id } });
    done(null, user);
  } catch (error) {
    done(error, null);
  }
});

export default passport;
