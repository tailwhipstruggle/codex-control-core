// Type declarations for session.mjs (Codex Control Core).
import type { WsClient, ConnectAppServerOptions } from './ws-client.mjs';

export interface TurnCompletion {
  threadId: string;
  turnId: string | null;
  status: string | null;
  turn: any;
}

export interface WaitForTurnOptions {
  turnId?: string | null;
  timeoutMs?: number;
  inactivityMs?: number;
}

export declare class AppServerSession {
  constructor(ws: WsClient, opts?: { onNotification?: ((msg: any) => void) | null });
  static connect(opts: ConnectAppServerOptions): Promise<AppServerSession>;
  readonly ws: WsClient;
  readonly closed: boolean;
  init?: any;
  waitForTurn(threadId: string, opts?: WaitForTurnOptions): Promise<TurnCompletion>;
  startTurn(threadId: string, input: any, opts?: Record<string, any>): Promise<any>;
  steerTurn(threadId: string, turnId: string, input: any): Promise<any>;
  interruptTurn(threadId: string, turnId: string): Promise<any>;
  close(): void;
}
