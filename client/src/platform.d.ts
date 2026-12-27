export {};
declare global {
  interface MaraDesktopStatus {
    version: string;
    platform: string;
    voice: string;
    overlayUrl: string;
    mobileOverlayUrl?: string;
    overlayRunning?: boolean;
    overlayError?: string;
    serverState?: "stopped" | "starting" | "ready" | "error";
    presetState?: "ready" | "error";
    verticalWindowOpen?: boolean;
    outputResolution?: string;
    outputAspectRatio?: string;
    tiktokConnected?: boolean;
    liveConnectionState?: "waiting" | "searching" | "connected" | "offline" | "ended" | "error" | "disconnected";
    eventStreamReady?: boolean;
    liveUsername?: string;
    connection?: "waiting" | "searching" | "connected" | "offline" | "ended" | "error" | "disconnected";
    overlayPort?: number;
    connectionMode?: "server" | "browser" | "socket" | "fallback";
    followerCount?: number;
    tiktokAuth?: MaraTikTokAuthStatus;
  }
  interface MaraTikTokAuthStatus { configured: boolean; connected: boolean; pending?: boolean; state?: "unconfigured" | "ready" | "awaitingAuthorization" | "authorized"; username?: string; expiresAt?: number; refreshExpiresAt?: number; }
  interface MaraLiveEvent { type: string; data?: Record<string, unknown>; username?: string; timestamp: number; }
  interface MaraActionRule { id: string; name: string; type: string; enabled: boolean; giftId?: string; giftName?: string; cards: number; responseMode: "brief" | "extended" | "deep"; questionMode: "base" | "random"; priority: "null" | "low" | "medium" | "high" | "immediate"; queueMove: number; cooldownSec: number; animation: string; tts: boolean; immediate: boolean; threshold: number; }
  interface LirienRuntimeSettings { voice: "local" | "silent"; responseMode: "brief" | "extended"; responseDuration: number; animationIntensity: "soft" | "standard" | "high"; fanClubEnabled: boolean; autoResponse: boolean; eventCooldown: number; socialInviteRate?: number; ttsSpeed?: number; ttsVolume: number; cardIntervalMs: number; readingRecoveryMs: number; queueWaitTimeoutMs: number; aiTimeoutMs: number; ttsTimeoutMs: number; maxSessionMs: number; musicEnabled: boolean; musicVolume: number; musicDuckedVolume: number; musicTrack: string; musicLoop: boolean; musicPlaying: boolean; }
  interface LirienMusicState { musicEnabled: boolean; musicVolume: number; musicDuckedVolume: number; musicTrack: string; musicLoop: boolean; musicPlaying: boolean; musicDucked: boolean; effectiveVolume: number; }
  interface MaraAiStatus { provider: string; model: string; configured: boolean; secureStorage: boolean; connectionState: string; error?: string; }
  interface MaraAiModel { name: string; displayName: string; description: string; }
  interface MaraAiResponse { fullText?: string; shortText?: string; advice?: string; aiSource?: string; aiStatus?: string; latencyMs?: number; }
  interface LirienEventDiagnostics {
    generatedAt: number;
    eventStats: { received: number; processed: number; duplicatesIgnored: number; failed: number; countsByType: Record<string, number>; recentEvents: Array<{ eventId: string; eventType: string; source: string; userId: string; receivedAt: number; processedAt?: number; state: string; durationMs: number; reasonCode?: string }> };
    sessionCounts: Record<string, number>;
    activeSession?: { sessionId: string; eventType: string; userId?: string; displayName: string; state: string; startedAt?: number; queuePosition?: number };
    waiting: Array<{ sessionId: string; eventType: string; userId?: string; displayName: string; queuePosition?: number; createdAt: number }>;
    sessionsRecent: Array<{ sessionId: string; eventType: string; userId?: string; displayName: string; state: string; queuePosition?: number; createdAt: number; startedAt?: number; finishedAt?: number; errorCode?: string; result?: string; aiStatus?: string; aiDurationMs?: number; ttsStatus?: string; ttsDurationMs?: number; ttsErrorCode?: string }>;
    transitions: Array<{ sessionId: string; from?: string; to: string; at: number }>;
    connectionErrors: Array<{ at: number; code: string }>;
    ttsActive: boolean;
    lastPresented?: { sessionId: string; userId?: string; displayedAt: number; cardCount: number };
  }
  interface Window {
    __MANUS_CONFIG__?: { projectId: string; oauthPortalUrl: string; apiUrl: string; apiBrowserKey: string };
    maraDesktop?: {
      getStatus?: () => Promise<MaraDesktopStatus>;
      getAiStatus?: () => Promise<MaraAiStatus>;
      configureAi?: (config: { apiKey: string; model: string }) => Promise<{ ok: boolean; status: MaraAiStatus; error?: string }>;
      resetAi?: () => Promise<{ ok: boolean; status: MaraAiStatus; error?: string }>;
      testAiConnection?: () => Promise<{ ok: boolean; status: MaraAiStatus; latencyMs?: number; model?: string; error?: string }>;
      getAiModels?: () => Promise<{ ok: boolean; status: MaraAiStatus; models: MaraAiModel[]; error?: string }>;
      testAi?: () => Promise<{ ok: boolean; status: MaraAiStatus; response: MaraAiResponse }>;
      getSettings?: () => Promise<LirienRuntimeSettings>;
      setSettings?: (settings: LirienRuntimeSettings) => Promise<{ ok: boolean; settings: LirienRuntimeSettings }>;
      getDiagnostics?: () => Promise<LirienEventDiagnostics>;
      getMusicState?: () => Promise<LirienMusicState>;
      playMusic?: () => Promise<LirienMusicState>;
      pauseMusic?: () => Promise<LirienMusicState>;
      resumeMusic?: () => Promise<LirienMusicState>;
      stopMusic?: () => Promise<LirienMusicState>;
      setMusicSettings?: (settings: Partial<LirienRuntimeSettings>) => Promise<LirienMusicState>;
      testTts?: () => Promise<{ ok: boolean; error?: string }>;
      cancelTestTts?: () => Promise<{ ok: boolean; cancelled?: boolean; error?: string }>;
      startOverlay?: () => Promise<Partial<MaraDesktopStatus>>;
      restartOverlay?: () => Promise<Partial<MaraDesktopStatus>>;
      openVerticalWindow?: () => Promise<{ ok: boolean; verticalWindowOpen?: boolean; outputResolution?: string; outputAspectRatio?: string }>;
      closeVerticalWindow?: () => Promise<{ ok: boolean; verticalWindowOpen?: boolean }>;
      connectLive?: (username: string) => Promise<{ connected: boolean; username?: string; roomId?: string; error?: string }>;
      disconnectLive?: () => Promise<{ connected: boolean }>;
      setConnectionMode?: (mode: "server" | "browser" | "socket" | "fallback") => Promise<{ ok: boolean; connectionMode: string }>;
      getTikTokAuthStatus?: () => Promise<MaraTikTokAuthStatus>;
      configureTikTokAuth?: (credentials: { clientKey: string; clientSecret: string }) => Promise<{ ok: boolean; error?: string; auth?: MaraTikTokAuthStatus }>;
      resetTikTokAuthConfig?: () => Promise<{ ok: boolean; error?: string; auth?: MaraTikTokAuthStatus }>;
      startTikTokAuth?: () => Promise<{ ok: boolean; pending?: boolean; error?: string; auth?: MaraTikTokAuthStatus }>;
      cancelTikTokAuth?: () => Promise<MaraTikTokAuthStatus>;
      logoutTikTok?: () => Promise<MaraTikTokAuthStatus>;
      getGifts?: (username: string) => Promise<{ ok: boolean; gifts?: Array<{ id: string; name: string; icon?: string; diamondCount?: number }>; error?: string }>;
      getGiftConfig?: () => Promise<Record<string, { action: string; cards: number; queueMove: number; animation: string; response: boolean }>>;
      setGiftConfig?: (config: Record<string, { action: string; cards: number; queueMove: number; animation: string; response: boolean }>) => Promise<{ ok: boolean }>;
      getActionRules?: () => Promise<Record<string, MaraActionRule>>;
      setActionRules?: (rules: Record<string, MaraActionRule>) => Promise<{ ok: boolean; rules?: Record<string, MaraActionRule> }>;
      getOverlayLayout?: () => Promise<unknown>;
      setOverlayLayout?: (layout: unknown) => Promise<{ ok: boolean; layout?: unknown }>;
      testEvent?: (kind: string) => Promise<{ ok: boolean; kind: string; timestamp: number }>;
      onEvent?: (callback: (payload: MaraLiveEvent) => void) => () => void;
    };
  }
}
