import type { components } from "./contracts";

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
  const headers: Record<string, string> = {};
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
    throw new ApiError(response.status, typeof content?.detail === "string" ? content.detail : "Não foi possível concluir a solicitação.");
  }
  return response.status === 204 ? undefined as T : response.json();
}

export function message(error: unknown) {
  return error instanceof ApiError ? error.message : "Não foi possível conectar ao LexShield AI. Tente novamente.";
}

export const stages = {
  queued: "Na fila", extracting: "Extraindo texto", analyzing: "Verificando evidências",
  complete: "Concluída", failed: "Falha na extração", cancelled: "Cancelada",
};

export const pending = (doc: Document) => ["queued", "extracting", "analyzing"].includes(doc.stage);

export const dateLabel = (seconds: number) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" }).format(seconds * 1000);

export function errorLabel(code: string | null | undefined) {
  switch (code) {
    case "password": return "Este PDF está protegido por senha. Envie uma cópia desbloqueada.";
    case "pages_limit": return "O documento excede o limite de páginas.";
    case "empty": return "O documento não contém páginas.";
    case "extraction_timeout": return "O tempo de extração foi excedido. Tente um arquivo menor.";
    case "invalid": return "O arquivo está corrompido ou não pôde ser lido.";
    default: return "Houve um erro no processamento. Tente enviar o documento novamente.";
  }
}
