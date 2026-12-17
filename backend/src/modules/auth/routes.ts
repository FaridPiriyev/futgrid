import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { config } from "../../config.js";
import {
  clearAuthCookies,
  isMobileClient,
  requireUser,
  setAuthCookies,
  ACCESS_COOKIE,
  REFRESH_COOKIE,
} from "../../lib/auth.js";
import { AppError } from "../../lib/errors.js";
import { randomToken, signAccessToken } from "../../lib/crypto.js";
import { enforceScopedLimit, rateLimitKey } from "../../lib/rate-limit.js";
import {
  forgotPassword,
  resendVerification,
  findOrCreateGoogleUser,
  login,
  logout,
  logoutAll,
  oauthIssueTokens,
  refresh,
  register,
  resetPassword,
  toPublicUser,
  verifyEmail,
} from "./service.js";
import {
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "./schemas.js";
import { parseLocale } from "../../lib/i18n.js";
import { prisma } from "../../lib/prisma.js";
import { getRedis } from "../../lib/redis.js";
import {
  CHALLENGE_RE,
  MOBILE_CODE_PREFIX,
  MOBILE_CODE_TTL,
  MOBILE_STATE_PREFIX,
  MOBILE_STATE_TTL,
  isAllowedMobileRedirect,
  verifierMatches,
  withParams,
  type MobileCode,
  type MobileState,
} from "./mobile.js";

const OAUTH_STATE_COOKIE = "futgrid_oauth_state";

export async function registerAuthRoutes(fastify: FastifyInstance): Promise<void> {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.post(
    "/auth/register",
    {
      schema: {
        tags: ["auth"],
        body: registerSchema,
      },
      ...(config.RATE_LIMIT_ENABLED
        ? { config: { rateLimit: { max: 30, timeWindow: "1 hour" } } }
        : {}),
    },
    async (request, reply) => {
      const user = await register(request.body, request);
      return reply.status(201).send({ user });
    },
  );

  app.post(
    "/auth/login",
    {
      schema: { tags: ["auth"], body: loginSchema },
      ...(config.RATE_LIMIT_ENABLED
        ? { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }
        : {}),
    },
    async (request, reply) => {
      const { user, tokens } = await login(request.body, request);
      if (isMobileClient(request)) {
        return reply.send({
          user: toPublicUser(user),
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          expiresIn: config.ACCESS_TOKEN_TTL_MINUTES * 60,
        });
      }
      setAuthCookies(reply, tokens);
      return reply.send({ user: toPublicUser(user) });
    },
  );

  app.post(
    "/auth/refresh",
    {
      schema: { tags: ["auth"], body: refreshSchema },
    },
    async (request, reply) => {
      const body = request.body ?? {};
      const raw = body.refreshToken ?? request.cookies[REFRESH_COOKIE];
      const { user, tokens } = await refresh(raw, request).catch((error: unknown) => {
        // The login is over: drop the old cookies so the visitor can go on playing as a guest.
        if (!isMobileClient(request) && !body.refreshToken) clearAuthCookies(reply);
        throw error;
      });
      if (isMobileClient(request) || body.refreshToken) {
        return reply.send({
          user: toPublicUser(user),
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          expiresIn: config.ACCESS_TOKEN_TTL_MINUTES * 60,
        });
      }
      setAuthCookies(reply, tokens);
      return reply.send({ user: toPublicUser(user) });
    },
  );

  app.post(
    "/auth/logout",
    { schema: { tags: ["auth"], body: refreshSchema } },
    async (request, reply) => {
      const raw = (request.body ?? {}).refreshToken ?? request.cookies[REFRESH_COOKIE];
      await logout(raw);
      clearAuthCookies(reply);
      return reply.send({ ok: true });
    },
  );

  app.post("/auth/logout-all", { schema: { tags: ["auth"] } }, async (request, reply) => {
    const user = requireUser(request);
    await logoutAll(user.id);
    clearAuthCookies(reply);
    return reply.send({ ok: true });
  });

  app.post(
    "/auth/verify-email",
    { schema: { tags: ["auth"], body: verifyEmailSchema } },
    async (request, reply) => {
      await verifyEmail(request.body.token);
      return reply.send({ ok: true });
    },
  );

  app.post(
    "/auth/resend-verification",
    { schema: { tags: ["auth"], body: resendVerificationSchema } },
    async (request, reply) => {
      await enforceScopedLimit(
        rateLimitKey("resend-verify", request.ip, request.body.email),
        5,
        60 * 60,
      );
      await resendVerification(request.body.email);
      return reply.send({ ok: true, message: "If this email needs verification, we sent a link" });
    },
  );

  app.post(
    "/auth/forgot-password",
    { schema: { tags: ["auth"], body: forgotPasswordSchema } },
    async (request, reply) => {
      await enforceScopedLimit(rateLimitKey("forgot", request.ip, request.body.email), 3, 60 * 60);
      await forgotPassword(request.body.email);
      return reply.send({
        ok: true,
        message: "If this email is registered, we sent a link",
      });
    },
  );

  app.post(
    "/auth/reset-password",
    { schema: { tags: ["auth"], body: resetPasswordSchema } },
    async (request, reply) => {
      await resetPassword(request.body.token, request.body.password);
      return reply.send({ ok: true });
    },
  );

  app.get(
    "/auth/google",
    {
      schema: {
        tags: ["auth"],
        // Mobile app only: where to send the one-time code, and its PKCE challenge.
        querystring: z.object({
          redirect: z.string().max(300).optional(),
          challenge: z.string().regex(CHALLENGE_RE).optional(),
        }),
      },
    },
    async (request, reply) => {
      const { redirect, challenge } = request.query;
      const mobile = redirect !== undefined || challenge !== undefined;
      if (mobile && (!redirect || !challenge || !isAllowedMobileRedirect(redirect))) {
        throw new AppError("VALIDATION_FAILED", { details: [{ field: "redirect", rule: "not_allowed" }] });
      }
      if (!config.GOOGLE_CLIENT_ID || !config.GOOGLE_CLIENT_SECRET) {
        if (mobile && redirect) return reply.redirect(withParams(redirect, { error: "not_configured" }));
        return reply.redirect(`${config.APP_URL}/hesab?oauth=error&reason=not_configured`);
      }
      const state = randomToken(24);
      if (mobile && redirect && challenge) {
        const redis = await getRedis();
        const entry: MobileState = { redirect, challenge };
        await redis.set(`${MOBILE_STATE_PREFIX}${state}`, JSON.stringify(entry), "EX", MOBILE_STATE_TTL);
      }
      reply.setCookie(OAUTH_STATE_COOKIE, state, {
        httpOnly: true,
        secure: config.COOKIE_SECURE,
        sameSite: "lax",
        path: "/v1/auth/google",
        maxAge: 600,
      });
      const params = new URLSearchParams({
        client_id: config.GOOGLE_CLIENT_ID,
        redirect_uri: config.GOOGLE_REDIRECT_URI,
        response_type: "code",
        scope: "openid email profile",
        state,
        prompt: "select_account",
      });
      return reply.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
    },
  );

  app.get(
    "/auth/google/callback",
    {
      schema: {
        tags: ["auth"],
        querystring: z.object({
          code: z.string().optional(),
          state: z.string().optional(),
          error: z.string().optional(),
        }),
      },
    },
    async (request, reply) => {
      // A sign-in started by the mobile app comes back here too; its state says where to go.
      let mobile: MobileState | null = null;
      if (request.query.state) {
        const redis = await getRedis();
        const raw = await redis.getdel(`${MOBILE_STATE_PREFIX}${request.query.state}`);
        if (raw) mobile = JSON.parse(raw) as MobileState;
      }
      const fail = (reason: string) =>
        mobile
          ? reply.redirect(withParams(mobile.redirect, { error: reason }))
          : reply.redirect(`${config.APP_URL}/hesab?oauth=error&reason=${encodeURIComponent(reason)}`);
      reply.clearCookie(OAUTH_STATE_COOKIE, { path: "/v1/auth/google" });
      if (!config.GOOGLE_CLIENT_ID || !config.GOOGLE_CLIENT_SECRET) return fail("not_configured");
      if (request.query.error) return fail("cancelled");
      const cookieState = request.cookies[OAUTH_STATE_COOKIE];
      if (!request.query.code || !cookieState || cookieState !== request.query.state) {
        return fail("state");
      }
      try {
        const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code: request.query.code as string,
            client_id: config.GOOGLE_CLIENT_ID,
            client_secret: config.GOOGLE_CLIENT_SECRET,
            redirect_uri: config.GOOGLE_REDIRECT_URI,
            grant_type: "authorization_code",
          }),
        });
        if (!tokenResponse.ok) throw new AppError("OAUTH_FAILED");
        const tokenData = (await tokenResponse.json()) as { access_token?: string };
        if (!tokenData.access_token) throw new AppError("OAUTH_FAILED");

        const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        if (!profileResponse.ok) throw new AppError("OAUTH_FAILED");
        const profile = (await profileResponse.json()) as {
          sub?: string;
          email?: string;
          name?: string;
          email_verified?: boolean;
          picture?: string;
        };
        if (!profile.sub || !profile.email) throw new AppError("OAUTH_FAILED");
        if (profile.email_verified !== true) {
          throw new AppError("OAUTH_FAILED", { message: "Google email is not verified" });
        }

        const user = await findOrCreateGoogleUser({
          providerAccountId: profile.sub,
          email: profile.email,
          name: profile.name,
          picture: profile.picture,
        });
        if (user.deletedAt) return fail("deleted");
        if (user.blockedAt) return fail("blocked");
        if (mobile) {
          const code = randomToken(24);
          const entry: MobileCode = { userId: user.id, challenge: mobile.challenge };
          const redis = await getRedis();
          await redis.set(`${MOBILE_CODE_PREFIX}${code}`, JSON.stringify(entry), "EX", MOBILE_CODE_TTL);
          return reply.redirect(withParams(mobile.redirect, { code }));
        }
        const tokens = await oauthIssueTokens(user, request);
        setAuthCookies(reply, tokens);
        return reply.redirect(`${config.APP_URL}/hesab?oauth=ok`);
      } catch (error) {
        request.log.warn({ err: error }, "google oauth failed");
        return fail(
          error instanceof AppError && /verified/i.test(error.message) ? "unverified" : "failed",
        );
      }
    },
  );

  // Mobile app: swap the one-time code from the Google callback for tokens (single use, 2 min).
  app.post(
    "/auth/mobile/exchange",
    {
      schema: {
        tags: ["auth"],
        body: z.object({
          code: z.string().min(20).max(100),
          verifier: z.string().min(43).max(128),
        }),
      },
      ...(config.RATE_LIMIT_ENABLED
        ? { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }
        : {}),
    },
    async (request, reply) => {
      const redis = await getRedis();
      const raw = await redis.getdel(`${MOBILE_CODE_PREFIX}${request.body.code}`);
      if (!raw) throw new AppError("TOKEN_INVALID");
      const entry = JSON.parse(raw) as MobileCode;
      if (!verifierMatches(request.body.verifier, entry.challenge)) throw new AppError("TOKEN_INVALID");
      const user = await prisma.user.findUnique({ where: { id: entry.userId } });
      if (!user || user.deletedAt) throw new AppError("ACCOUNT_DELETED");
      if (user.blockedAt) throw new AppError("ACCOUNT_BLOCKED");
      const tokens = await oauthIssueTokens(user, request);
      return reply.send({
        user: toPublicUser(user),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: config.ACCESS_TOKEN_TTL_MINUTES * 60,
      });
    },
  );

  app.get("/auth/socket-token", async (request) => {
    const user = requireUser(request);
    const account = await prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, username: true, displayName: true, avatarUrl: true },
    });
    if (!account) throw new AppError("NOT_FOUND");
    return {
      token: await signAccessToken(account.id, user.role),
      expiresIn: config.ACCESS_TOKEN_TTL_MINUTES * 60,
      user: account,
    };
  });

  app.get("/auth/csrf", async (request) => {
    const token = request.cookies[ACCESS_COOKIE] ? "cookie-session" : "none";
    return { mode: token, originRequired: true };
  });

  app.get("/auth/locale", async (request) => ({
    locale: parseLocale(request.headers["accept-language"] as string | undefined),
  }));
}
