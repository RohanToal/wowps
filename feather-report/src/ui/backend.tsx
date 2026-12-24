"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Chat, ParsedChat } from "../engine/types";
import type { ChatDetail, ChatNumbers, ChatSummary, Me, NewOrder, ReportView } from "../shared";
import { Problem } from "../shared";

/** Everything the screens ask for. The real one talks to the server, the preview's keeps it all in the browser. */
export interface Backend {
  me(): Promise<Me>;
  saveChat(chat: Chat): Promise<string>;
  listChats(): Promise<ChatSummary[]>;
  getChat(id: string): Promise<ChatDetail>;
  getNumbers(id: string): Promise<ChatNumbers>;
  /** Adds what isn't here yet from another export of the same chat. Resolves to how many messages that was. */
  addMessages(id: string, more: ParsedChat): Promise<number>;
  deleteChat(id: string): Promise<void>;
  order(chat: string, order: NewOrder): Promise<string>;
  getReport(id: string): Promise<ReportView>;
  retry(id: string): Promise<void>;
  /** Orders the same report once more, as a new one. Resolves to its id. */
  again(id: string): Promise<string>;
  share(id: string, shared: boolean): Promise<void>;
  deleteReport(id: string): Promise<void>;
  sendCode(email: string): Promise<void>;
  checkCode(email: string, code: string): Promise<void>;
  logout(): Promise<void>;
  deleteEverything(): Promise<void>;
  /** The address to give to other people. Only the browser knows it: use `useLinkTo`. Null when this copy has no links to share. */
  linkTo: ((report: string) => string) | null;
}

const BackendContext = createContext<Backend | null>(null);
const MeContext = createContext<{ me: Me | null; refresh: () => Promise<void> }>({ me: null, refresh: async () => {} });

export function BackendProvider({ backend, children }: { backend: Backend; children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const refresh = useCallback(() => backend.me().then(setMe, () => {}), [backend]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const value = useMemo(() => ({ me, refresh }), [me, refresh]);
  return (
    <BackendContext value={backend}>
      <MeContext value={value}>{children}</MeContext>
    </BackendContext>
  );
}

export function useBackend(): Backend {
  const backend = useContext(BackendContext);
  if (!backend) throw new Error("BackendProvider is missing.");
  return backend;
}

const never = () => () => {};

/** A report's address, or an empty string while the server is drawing the page. */
export function useLinkTo(report: string): string {
  const { linkTo } = useBackend();
  return useSyncExternalStore(
    never,
    () => linkTo?.(report) ?? "",
    () => "",
  );
}

/** Null until the server has answered. */
export const useMe = () => useContext(MeContext);

export const wordsFor = (e: unknown): string =>
  e instanceof Problem || (e instanceof Error && e.name === "ImportError")
    ? e.message
    : "Something went wrong. Check your connection and try again.";
