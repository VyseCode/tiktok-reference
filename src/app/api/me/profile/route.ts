import { requireUser } from "@/lib/auth";
import { handleError, ok, readJson } from "@/lib/errors";
import { profilePatchSchema } from "@/lib/domain/schemas";
import { updateProfile } from "@/lib/domain/users-service";

export async function PATCH(request: Request) {
  try {
    const session = await requireUser();
    const body = profilePatchSchema.parse(await readJson(request));
    const user = await updateProfile(session.userId, body);
    return ok({ user });
  } catch (error) {
    return handleError(error);
  }
}
