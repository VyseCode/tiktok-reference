import { getSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/errors";
import { notFound } from "@/lib/errors";
import { getUserByUsername, followingSet } from "@/lib/domain/users-service";
import { publicUser } from "@/lib/domain/serialize";

export async function GET(_request: Request, ctx: { params: Promise<{ username: string }> }) {
  try {
    const { username } = await ctx.params;
    const session = await getSession();
    const user = await getUserByUsername(username);
    if (!user) throw notFound("User not found.");
    if (user.isPrivate && session?.userId !== String(user._id)) {
      // Minimal public card only; counts/tabs hidden by ownership rules.
      return ok({ user: { ...publicUser(user, { selfId: session?.userId ?? null }), bio: "", followerCount: 0, followingCount: 0, likeCount: 0 } });
    }
    const following = await followingSet(session?.userId ?? null);
    return ok({ user: publicUser(user, { followingIds: following, selfId: session?.userId ?? null }) });
  } catch (error) {
    return handleError(error);
  }
}
