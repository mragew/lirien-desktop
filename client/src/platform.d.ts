export {};
declare global {
  interface MaraDesktopStatus {
    version: string;
    platform: string;
    voice: string;
    overlayUrl: string;
    overlayRunning?: boolean;
    overlayError?: string;
    tiktokConnected?: boolean;
    liveConnectionState?: "waiting" | "searching" | "connected" | "offline" | "ended" | "error" | "disconnected";
    eventStreamReady?: boolean;
    liveUsername?: string;
    connection?: "waiting" | "searching" | "connected" | "offline" | "ended" | "error" | "disconnected";
    overlayPort?: number;
  }
  interface MaraLiveEvent { type: string; data?: Record<string, unknown>; username?: string; timestamp: number; }
  interface Window {
    __MANUS_CONFIG__?: { projectId: string; oauthPortalUrl: string; apiUrl: string; apiBrowserKey: string };
    maraDesktop?: {
      getStatus?: () => Promise<MaraDesktopStatus>;
      startOverlay?: () => Promise<Partial<MaraDesktopStatus>>;
      restartOverlay?: () => Promise<Partial<MaraDesktopStatus>>;
      connectLive?: (username: string) => Promise<{ connected: boolean; username?: string; roomId?: string; error?: string }>;
      disconnectLive?: () => Promise<{ connected: boolean }>;
      getGifts?: (username: string) => Promise<{ ok: boolean; gifts?: Array<{ id: string; name: string; icon?: string; diamondCount?: number }>; error?: string }>;
      getGiftConfig?: () => Promise<Record<string, { action: string; cards: number; queueMove: number; animation: string; response: boolean }>>;
      setGiftConfig?: (config: Record<string, { action: string; cards: number; queueMove: number; animation: string; response: boolean }>) => Promise<{ ok: boolean }>;
      getOverlayLayout?: () => Promise<unknown>;
      setOverlayLayout?: (layout: unknown) => Promise<{ ok: boolean; layout?: unknown }>;
      testEvent?: (kind: string) => Promise<{ ok: boolean; kind: string; timestamp: number }>;
      onEvent?: (callback: (payload: MaraLiveEvent) => void) => () => void;
    };
  }
}
