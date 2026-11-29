import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { config } from "../../config.js";
import { requireUser } from "../../lib/auth.js";
import { sendPushToUser } from "../../lib/push.js";
import { prisma } from "../../lib/prisma.js";
import { emitToUser, INVITE_TTL_S, inviteKey } from "../duel/socket.js";
import { readRoom } from "../duel/store.js";
import { getRedis } from "../../lib/redis.js";
import { getPublicProfile, listFriends, removeFriend, requestFriend } from "./service.js";

const usernameParams = z.object({ username: z.string().min(1).max(40) });

export async function registerSocialRoutes(fastify: FastifyInstance): Promise<void> {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/players/:username",
    { schema: { tags: ["social"], params: usernameParams } },
    async (request) => getPublicProfile(request.params.username, request.identity?.userId),
  );

  // Pending game invites. The socket delivers them live; this is the safety net the page polls
  // (sleeping phone tabs, a dropped socket, a friend who opened the site a minute later).
  app.get("/invites", { schema: { tags: ["social"] } }, async (request, reply) => {
    const user = requireUser(request);
    reply.header("Cache-Control", "private, no-store");
    const redis = await getRedis();
    const stored = await redis.hgetall(inviteKey(user.id));
    const invites: unknown[] = [];
    for (const [code, raw] of Object.entries(stored)) {
      let invite: { at?: number } | null = null;
      try {
        invite = JSON.parse(raw);
      } catch {
        invite = null;
      }
      const room = invite ? await readRoom(redis, code) : null;
      const fresh = invite && Date.now() - Number(invite.at ?? 0) < INVITE_TTL_S * 1000;
      if (!room || room.status !== "waiting" || !fresh) {
        await redis.hdel(inviteKey(user.id), code);
        continue;
      }
      invites.push(invite);
    }
    return { invites };
  });

  app.delete(
    "/invites/:code",
    { schema: { tags: ["social"], params: z.object({ code: z.string().regex(/^\d{6}$/) }) } },
    async (request) => {
      const user = requireUser(request);
      const redis = await getRedis();
      await redis.hdel(inviteKey(user.id), request.params.code);
      emitToUser(user.id, "invite:gone", { code: request.params.code });
      return { ok: true };
    },
  );

  app.get("/friends", { schema: { tags: ["social"] } }, async (request) => {
    const user = requireUser(request);
    return listFriends(user.id);
  });

  app.post(
    "/friends/:username",
    {
      schema: { tags: ["social"], params: usernameParams },
      ...(config.RATE_LIMIT_ENABLED ? { config: { rateLimit: { max: 30, timeWindow: "1 hour" } } } : {}),
    },
    async (request) => {
      const user = requireUser(request);
      const result = await requestFriend(user.id, request.params.username);
      if (result.notifyUserId) {
        const me = await prisma.user.findUnique({
          where: { id: user.id },
          select: { username: true, displayName: true, avatarUrl: true },
        });
        const from = {
          username: me?.username ?? "",
          displayName: me?.displayName ?? me?.username ?? "?",
          avatarUrl: me?.avatarUrl ?? null,
        };
        // Live notice in every open tab of the other player; push for when they are away.
        if (result.status === "friends") {
          emitToUser(result.notifyUserId, "friend:accepted", from);
        } else {
          emitToUser(result.notifyUserId, "friend:request", from);
          void sendPushToUser(
            result.notifyUserId,
            "FutGrid",
            `${from.displayName} səni dost əlavə etmək istəyir`,
            { type: "friend_request", username: from.username },
          ).catch(() => {});
        }
      }
      return { status: result.status };
    },
  );

  app.delete(
    "/friends/:username",
    { schema: { tags: ["social"], params: usernameParams } },
    async (request) => {
      const user = requireUser(request);
      return removeFriend(user.id, request.params.username);
    },
  );
}
