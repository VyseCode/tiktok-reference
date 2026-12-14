import { requireUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models";
import { handleError, ok, readJson } from "@/lib/errors";
import { settingsPatchSchema } from "@/lib/domain/schemas";
import { updateSettings } from "@/lib/domain/users-service";

export async function GET() {
  try {
    const session = await requireUser();
    await connectDB();
    const user = await User.findById(session.userId)
      .select("isPrivate allowComments allowDuet allowStitch commentFilterKeywords notifyLikes notifyComments notifyFollows")
      .lean();
    if (!user) return ok({ settings: null });
    return ok({
      settings: {
        ...user,
        allowStitch: user.allowStitch ?? true,
        commentFilterKeywords: user.commentFilterKeywords ?? [],
      },
    });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireUser();
    const body = settingsPatchSchema.parse(await readJson(request));
    const settings = await updateSettings(session.userId, body);
    return ok({ settings });
  } catch (error) {
    return handleError(error);
  }
}
