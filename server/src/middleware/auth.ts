import type { RequestHandler } from 'express';
import { type AuthUser, verifyJwt } from '@/services/auth-service';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const AUTH_COOKIE = 'token';

export const requireAuth: RequestHandler = (req, res, next) => {
  const token: unknown = req.cookies?.[AUTH_COOKIE];
  const user = typeof token === 'string' ? verifyJwt(token) : null;
  if (!user) {
    res.status(401).json({ success: false, error: 'Not authenticated' });
    return;
  }
  req.user = user;
  next();
};

/** Sets `req.user` when a valid session cookie is present; never rejects. */
export const optionalAuth: RequestHandler = (req, _res, next) => {
  const token: unknown = req.cookies?.[AUTH_COOKIE];
  req.user = (typeof token === 'string' && verifyJwt(token)) || undefined;
  next();
};
