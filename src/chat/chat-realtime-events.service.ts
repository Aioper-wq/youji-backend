import { Injectable } from '@nestjs/common';

import type { MessageResponse } from './chat.service';

export type ChatRealtimeEvent =
  | { type: 'message:new'; conversation_id: string; message: MessageResponse }
  | { type: 'message:recalled'; conversation_id: string; message: MessageResponse }
  | { type: 'conversation:read'; conversation_id: string; user_id: string; message_id: string }
  | { type: 'conversation:updated'; conversation_id: string; updated_at: Date }
  | { type: 'conversation:access_revoked'; conversation_id: string; user_id: string };

type ChatRealtimeListener = (event: ChatRealtimeEvent) => void;

@Injectable()
export class ChatRealtimeEventsService {
  private readonly listeners = new Set<ChatRealtimeListener>();

  publish(event: ChatRealtimeEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  subscribe(listener: ChatRealtimeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
