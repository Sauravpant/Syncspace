import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { GITHUB_CALLBACK_URL, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, JWT_SECRET } from '@/config';
import { prisma } from '@/lib/prisma';
import { redis } from '@/lib/redis';

export type AuthUser = { userId: string; githubId: string; name: string; email: string | null };

const JWT_TTL_SECONDS = 7 * 24 * 60 * 60;
const WS_TOKEN_TTL_SECONDS = 60;

export const JWT_MAX_AGE_MS = JWT_TTL_SECONDS * 1000;

export function signJwt(user: AuthUser): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn: JWT_TTL_SECONDS });
}

export function verifyJwt(token: string): AuthUser | null {
  try {
    const { userId, githubId, name, email } = jwt.verify(token, JWT_SECRET) as AuthUser;
    return { userId, githubId, name, email };
  } catch {
    return null;
  }
}

export function randomToken(): string {
  return randomBytes(32).toString('hex');
}

export function githubAuthorizeUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: GITHUB_CLIENT_ID,
    redirect_uri: GITHUB_CALLBACK_URL,
    scope: 'read:user user:email',
    state,
  });
  return `https://github.com/login/oauth/authorize?${params}`;
}

type GithubProfile = { id: number; login: string; name: string | null; avatar_url: string };
type GithubEmail = { email: string; primary: boolean; verified: boolean };

async function githubGet<T>(path: string, accessToken: string): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`GitHub API ${path} failed: ${res.status}`);
  return (await res.json()) as T;
}

/** Exchanges an OAuth code for a GitHub profile and upserts the matching user. */
export async function loginWithGithubCode(code: string): Promise<AuthUser> {
  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      client_id: GITHUB_CLIENT_ID,
      client_secret: GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: GITHUB_CALLBACK_URL,
    }),
  });
  const tokenBody = (await tokenRes.json()) as { access_token?: string; error?: string };
  if (!tokenBody.access_token) throw new Error(`GitHub token exchange failed: ${tokenBody.error}`);

  // The GitHub access token is used only here and never stored.
  const [profile, emails] = await Promise.all([
    githubGet<GithubProfile>('/user', tokenBody.access_token),
    githubGet<GithubEmail[]>('/user/emails', tokenBody.access_token),
  ]);
  const email = emails.find((e) => e.primary && e.verified)?.email ?? null;
  const githubId = String(profile.id);
  const fields = {
    name: profile.name ?? profile.login,
    username: profile.login.toLowerCase(),
    email,
    avatarUrl: profile.avatar_url,
  };

  const user = await prisma.user.upsert({
    where: { githubId },
    update: fields,
    create: { githubId, ...fields },
  });
  return { userId: user.id, githubId, name: user.name, email: user.email };
}

export async function createWsToken(user: AuthUser): Promise<string> {
  const token = randomToken();
  await redis.set(`ws-token:${token}`, JSON.stringify(user), { EX: WS_TOKEN_TTL_SECONDS });
  return token;
}

/** Single use: the token is deleted as it is read. */
export async function consumeWsToken(token: string): Promise<AuthUser | null> {
  const value = await redis.getDel(`ws-token:${token}`);
  return value ? (JSON.parse(value) as AuthUser) : null;
}
