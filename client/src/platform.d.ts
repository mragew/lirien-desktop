export {};
declare global {
  interface MaraDesktopStatus {
    version: string;
    platform: string;
    voice: string;
    overlayUrl: string;
    overlayRunning?: boolean;
    tiktokConnected?: boolean;
  }

  interface Window {
    __MANUS_CONFIG__?: {
      projectId: string; oauthPortalUrl: string; apiUrl: string; apiBrowserKey: string;
    };
    maraDesktop?: {
      getStatus?: () => Promise<MaraDesktopStatus>;
      startOverlay?: () => Promise<Partial<MaraDesktopStatus>>;
      testEvent?: (kind: string) => Promise<{ ok: boolean; kind: string; timestamp: number }>;
    };
  }
}
