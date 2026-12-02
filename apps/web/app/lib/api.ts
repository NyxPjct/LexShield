import type { components } from "./contracts";
import { translate, type Locale, type CopyKey } from "./copy";
import { readLocale } from "./preferences";

export type Document = components["schemas"]["DocumentView"];
export type Profile = components["schemas"]["Profile"];
export type Page = components["schemas"]["PageView"];
export type Finding = components["schemas"]["Finding"];
export type DocumentList = components["schemas"]["DocumentList"];
export type Options = Pick<components["schemas"]["TextDocument"], "title" | "retain" | "category" | "jurisdiction" | "language" | "use_ai">;
export type Capabilities = {ai_enabled: boolean; max_upload_mb: number; max_pages: number; temp_hours: number};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, method = "GET", body?: object): Promise<T> {
  const locale = readLocale();
  const headers: Record<string, string> = {"X-LexShield-Locale": locale};
  if (method !== "GET") headers["X-LexShield-Request"] = "1";
  if ((body || method === "POST") && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  const response = await fetch(`/api/v1${path}`, {
    method, headers, body: body instanceof FormData ? body : method === "POST" ? JSON.stringify(body ?? {}) : undefined,
    cache: "no-store",
  });
  if (!response.ok) {
    const content = await response.json().catch(() => null);
    throw new ApiError(response.status, typeof content?.detail === "string" ? content.detail : translate(locale, "requestFailed"));
  }
  return response.status === 204 ? undefined as T : response.json();
}

export function message(error: unknown) {
  return error instanceof ApiError ? error.message : translate(readLocale(), "connectionFailed");
}

export const pending = (doc: Document) => ["queued", "extracting", "analyzing"].includes(doc.stage);

export const dateLabel = (seconds: number, locale: Locale) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(seconds * 1000);

const extractionErrors: Record<string, CopyKey> = {
  password: "passwordError",
  pages_limit: "pagesLimitError",
  empty: "emptyError",
  extraction_timeout: "timeoutError",
  invalid: "invalidFileError",
};

export function errorLabel(code: string | null | undefined, locale: Locale) {
  const key = code && Object.hasOwn(extractionErrors, code) ? extractionErrors[code] : "processingError";
  return translate(locale, key);
}
