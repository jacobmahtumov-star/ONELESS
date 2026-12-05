import React, { createContext, useContext } from "react";
import { useSmoothAiChat } from "../hooks/useSmoothAiChat";
import type { WorkspaceData } from "../types";

type AiChatContextValue = ReturnType<typeof useSmoothAiChat>;

const AiChatContext = createContext<AiChatContextValue | null>(null);

export function AiChatProvider({
  data,
  children,
}: {
  data: WorkspaceData;
  children: React.ReactNode;
}) {
  const chat = useSmoothAiChat(data, "oneless.chat.v1");
  return <AiChatContext.Provider value={chat}>{children}</AiChatContext.Provider>;
}

export function useSharedAiChat(): AiChatContextValue {
  const ctx = useContext(AiChatContext);
  if (!ctx) {
    throw new Error("useSharedAiChat must be used within AiChatProvider");
  }
  return ctx;
}
