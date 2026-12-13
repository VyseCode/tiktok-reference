import { cookies } from "next/headers";
import { handleError, ok, readJson } from "@/lib/errors";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/auth";
import { loginSchema } from "@/lib/domain/schemas";
import { loginUser } from "@/lib/domain/users-service";
import { publicUser } from "@/lib/domain/serialize";

export async function POST(request: Request) {
  try {
    const body = loginSchema.parse(await readJson(request));
    const { user } = await loginUser(body.email, body.password);
    const token = await signSession({ userId: String(user._id), email: user.email });
    (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions());
    return ok({ user: publicUser(user, { selfId: String(user._id) }) });
  } catch (error) {
    return handleError(error);
  }
}
