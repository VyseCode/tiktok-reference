import { cookies } from "next/headers";
import { handleError, ok } from "@/lib/errors";
import { SESSION_COOKIE } from "@/lib/auth";

export async function POST() {
  try {
    (await cookies()).delete(SESSION_COOKIE);
    return ok({ loggedOut: true });
  } catch (error) {
    return handleError(error);
  }
}
