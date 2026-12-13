import { cookies } from "next/headers";
import { handleError, ok, readJson } from "@/lib/errors";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/auth";
import { registerSchema } from "@/lib/domain/schemas";
import { registerUser } from "@/lib/domain/users-service";

export async function POST(request: Request) {
  try {
    const body = registerSchema.parse(await readJson(request));
    const user = await registerUser(body);
    const token = await signSession({ userId: user.id, email: body.email });
    (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions());
    return ok({ user }, 201);
  } catch (error) {
    return handleError(error);
  }
}
