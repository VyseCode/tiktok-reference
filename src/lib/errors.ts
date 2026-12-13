import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status = 400,
    public readonly code = "ERROR",
    public readonly details?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const badRequest = (m = "Invalid request.", details?: Record<string, string>) =>
  new ApiError(m, 400, "VALIDATION", details);
export const unauthorized = (m = "You must be signed in to do that.") =>
  new ApiError(m, 401, "UNAUTHORIZED");
export const forbidden = (m = "You do not have permission to do that.") =>
  new ApiError(m, 403, "FORBIDDEN");
export const notFound = (m = "Not found.") => new ApiError(m, 404, "NOT_FOUND");
export const conflict = (m = "That conflicts with existing data.") =>
  new ApiError(m, 409, "CONFLICT");

export function ok<T>(data: T, status = 200, meta?: Record<string, unknown>) {
  const body: Record<string, unknown> = { ok: true, data };
  if (meta) body.meta = meta;
  return NextResponse.json(body, { status });
}

export function fail(error: ApiError | { message: string; status: number; code: string; details?: Record<string, string> }) {
  const body: Record<string, unknown> = {
    ok: false,
    error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) },
  };
  return NextResponse.json(body, { status: error.status });
}

export function handleError(error: unknown) {
  if (error instanceof ApiError) return fail(error);
  if (error instanceof ZodError) {
    const details: Record<string, string> = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "body";
      if (!details[key]) details[key] = issue.message;
    }
    return fail(badRequest(error.issues[0]?.message ?? "Invalid input.", details));
  }
  if (error && typeof error === "object" && "code" in error && (error as { code: unknown }).code === 11000) {
    return fail(conflict("That value is already in use."));
  }
  if (error && typeof error === "object" && "name" in error && (error as { name: unknown }).name === "CastError") {
    return fail(badRequest("Invalid identifier."));
  }
  if (error && typeof error === "object" && "name" in error && (error as { name: unknown }).name === "ValidationError") {
    return fail(badRequest("The record did not pass validation."));
  }
  if (
    error &&
    typeof error === "object" &&
    "name" in error &&
    ["MongoServerSelectionError", "MongoNetworkError", "MongoNotConnectedError"].includes(
      String((error as { name: unknown }).name),
    )
  ) {
    return fail(new ApiError("Database unavailable. Please try again shortly.", 503, "UNAVAILABLE"));
  }
  console.error("[api] unexpected error:", error);
  return fail(new ApiError("Something went wrong. Please try again.", 500, "INTERNAL"));
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw badRequest("Request body must be valid JSON.");
  }
}
