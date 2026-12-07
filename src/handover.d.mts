import type { PipeClient } from './pipe-client.mjs';
import type { WsClient } from './ws-client.mjs';

export declare function codexHome(env?: NodeJS.ProcessEnv): string;
export declare function writerLockPath(threadId: string, home?: string): string;
export declare function writerLockExists(threadId: string, home?: string): boolean;
export declare function waitForWriterLock(
  threadId: string,
  opts: { present: boolean; timeoutMs?: number; pollMs?: number; home?: string },
): Promise<boolean>;
export declare function checkinViaPipe(
  client: PipeClient,
  threadId: string,
  opts?: { timeoutMs?: number; pollMs?: number; home?: string },
): Promise<{ released: true; via: 'pipe' }>;
export declare function checkinViaServer(
  ws: WsClient,
  threadId: string,
): Promise<{ released: true; via: 'app-server' }>;
export declare function checkoutViaServer(
  ws: WsClient,
  threadId: string,
): Promise<{ resumed: true; thread: unknown }>;
export declare function ensureDesktopAvailable(
  client: PipeClient,
  threadId: string,
  home?: string,
): Promise<{ heldByDesktop: boolean; available?: true }>;
