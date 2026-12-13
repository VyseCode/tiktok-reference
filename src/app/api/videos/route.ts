import { requireUser } from "@/lib/auth";
import { handleError, ok, readJson } from "@/lib/errors";
import { createVideoSchema } from "@/lib/domain/schemas";
import { createVideo } from "@/lib/domain/videos-service";

export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const body = createVideoSchema.parse(await readJson(request));
    const video = await createVideo(session.userId, body);
    return ok({ video }, 201);
  } catch (error) {
    return handleError(error);
  }
}
