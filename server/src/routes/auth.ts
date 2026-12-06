import { type CookieOptions, Router } from 'express';
import { CLIENT_URL, IS_PRODUCTION } from '@/config';
import { prisma } from '@/lib/prisma';
import { AUTH_COOKIE, requireAuth } from '@/middleware/auth';
import {
  JWT_MAX_AGE_MS,
  createWsToken,
  githubAuthorizeUrl,
  loginWithGithubCode,
  randomToken,
  signJwt,
} from '@/services/auth-service';

const STATE_COOKIE = 'oauth_state';
const cookieBase: CookieOptions = {
  httpOnly: true,
  secure: IS_PRODUCTION,
  sameSite: 'lax',
  path: '/',
};

export const authRouter = Router();

authRouter.get('/github', (_req, res) => {
  // `state` ties the callback to this browser and blocks login CSRF.
  const state = randomToken();
  res.cookie(STATE_COOKIE, state, { ...cookieBase, maxAge: 10 * 60 * 1000 });
  res.redirect(githubAuthorizeUrl(state));
});

authRouter.get('/github/callback', async (req, res) => {
  const { code, state } = req.query;
  const expectedState: unknown = req.cookies?.[STATE_COOKIE];
  res.clearCookie(STATE_COOKIE, cookieBase);

  if (typeof code !== 'string' || typeof state !== 'string' || state !== expectedState) {
    res.redirect(`${CLIENT_URL}/login?error=invalid_state`);
    return;
  }

  try {
    const user = await loginWithGithubCode(code);
    res.cookie(AUTH_COOKIE, signJwt(user), { ...cookieBase, maxAge: JWT_MAX_AGE_MS });
    res.redirect(`${CLIENT_URL}/?authenticated=true`);
  } catch (err) {
    console.error('GitHub login failed:', err);
    res.redirect(`${CLIENT_URL}/login?error=github_failed`);
  }
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: { id: true, name: true, email: true, avatarUrl: true, createdAt: true },
  });
  if (!user) {
    res.status(401).json({ success: false, error: 'Not authenticated' });
    return;
  }
  res.json({ success: true, data: user });
});

authRouter.get('/ws-token', requireAuth, async (req, res) => {
  const token = await createWsToken(req.user!);
  res.json({ success: true, data: { token } });
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE, cookieBase);
  res.json({ success: true });
});
