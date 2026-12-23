import { pack, packNewer } from "../engine/wire";
import { Problem, type ApiError } from "../shared";
import type { Backend } from "./backend";

async function call<T>(method: string, path: string, body?: Blob | object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      body: body instanceof Blob ? body : body && JSON.stringify(body),
      headers: body ? { "Content-Type": body instanceof Blob ? "application/gzip" : "application/json" } : undefined,
      cache: "no-store",
    });
  } catch {
    throw new Problem("offline", "Couldn't reach the site. Check your connection and try again.", 0);
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const { error } = (data ?? {}) as Partial<ApiError>;
    throw new Problem(error?.code ?? "broken", error?.message ?? "Something broke on our side. Try again in a minute.", response.status);
  }
  return data as T;
}

const zipped = (value: unknown): Promise<Blob> =>
  new Response(new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream("gzip"))).blob();

export const http: Backend = {
  me: () => call("GET", "me"),
  saveChat: async (chat) => (await call<{ id: string }>("POST", "chats", await zipped(pack(chat)))).id,
  listChats: () => call("GET", "chats"),
  getChat: (id) => call("GET", `chats/${id}`),
  getNumbers: (id) => call("GET", `chats/${id}/numbers`),
  addMessages: async (id, newer, since) =>
    (await call<{ added: number }>("PATCH", `chats/${id}`, await zipped(packNewer(newer, since)))).added,
  deleteChat: (id) => call("DELETE", `chats/${id}`),
  order: async (chat, order) => (await call<{ id: string }>("POST", `chats/${chat}/reports`, order)).id,
  getReport: (id) => call("GET", `reports/${id}`),
  retry: (id) => call("POST", `reports/${id}/retry`),
  again: async (id) => (await call<{ id: string }>("POST", `reports/${id}/again`)).id,
  share: (id, shared) => call("POST", `reports/${id}/share`, { shared }),
  deleteReport: (id) => call("DELETE", `reports/${id}`),
  sendCode: (email) => call("POST", "login", { email }),
  checkCode: (email, code) => call("POST", "login/check", { email, code }),
  logout: () => call("POST", "logout"),
  deleteEverything: () => call("DELETE", "me"),
  linkTo: (report) => `${window.location.origin}/r/${report}`,
};
