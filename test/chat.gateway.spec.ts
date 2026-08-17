import { ChatGateway } from '../src/chat/chat.gateway';
import type { AccessTokenValidationService } from '../src/auth/access-token-validation.service';
import type { ChatRealtimeEventsService } from '../src/chat/chat-realtime-events.service';
import type { ChatService } from '../src/chat/chat.service';

const user = { id: 'user-db-id', userId: 'YJ23AEF190B21991E1C', sessionId: 'session-id' };

interface FakeSocket {
  data: { user?: typeof user };
  handshake: { auth: { token: string }; headers: Record<string, string> };
  join: jest.Mock;
  leave: jest.Mock;
  emit: jest.Mock;
  disconnect: jest.Mock;
}

type SocketMiddleware = (socket: unknown, next: (error?: Error) => void) => void;

const socket = (authenticated = true): FakeSocket =>
  ({
    data: authenticated ? { user } : {},
    handshake: { auth: { token: 'access-token' }, headers: {} },
    join: jest.fn(),
    leave: jest.fn(),
    emit: jest.fn(),
    disconnect: jest.fn(),
  }) as FakeSocket;

describe('ChatGateway', () => {
  const chatService = {
    getConversation: jest.fn(),
    sendMessage: jest.fn(),
    markRead: jest.fn(),
  } as unknown as ChatService;
  const accessTokenValidationService = {
    validate: jest.fn(),
    extractBearerToken: jest.fn((value: string) => value.replace('Bearer ', '')),
  } as unknown as AccessTokenValidationService;
  const realtimeEvents = {
    subscribe: jest.fn(() => jest.fn()),
  } as unknown as ChatRealtimeEventsService;
  let gateway: ChatGateway;

  beforeEach(() => {
    jest.clearAllMocks();
    gateway = new ChatGateway(chatService, accessTokenValidationService, realtimeEvents);
  });

  it('uses the validated Socket identity and checks conversation membership before joining a room', async () => {
    const client = socket();
    await expect(
      gateway.joinConversation(client as never, {
        conversation_id: 'conversation_1234567890ABCDEF',
      }),
    ).resolves.toEqual({
      conversation_id: 'conversation_1234567890ABCDEF',
      joined: true,
    });
    expect(chatService.getConversation).toHaveBeenCalledWith(
      user.id,
      'conversation_1234567890ABCDEF',
    );
    expect(client.join).toHaveBeenCalledWith('conversation:conversation_1234567890ABCDEF');
  });

  it('rejects unauthenticated room joins without calling the chat service', async () => {
    const client = socket(false);
    await expect(
      gateway.joinConversation(client as never, {
        conversation_id: 'conversation_1234567890ABCDEF',
      }),
    ).resolves.toEqual({
      error: { status_code: 401, message: 'UNAUTHORIZED' },
    });
    expect(chatService.getConversation).not.toHaveBeenCalled();
    expect(client.disconnect).toHaveBeenCalledWith(true);
  });

  it('installs handshake authentication before Socket.IO accepts a connection', async () => {
    let middleware: SocketMiddleware | undefined;
    const server = {
      use: jest.fn((nextMiddleware: SocketMiddleware) => {
        middleware = nextMiddleware;
      }),
    };
    const client = socket(false);
    const next = jest.fn();
    jest.mocked(accessTokenValidationService.validate).mockResolvedValue(user);

    gateway.afterInit(server as never);
    expect(middleware).toBeDefined();
    middleware?.(client, next);
    await new Promise((resolve) => setImmediate(resolve));

    expect(accessTokenValidationService.validate).toHaveBeenCalledWith('access-token');
    expect(client.data.user).toEqual(user);
    expect(next).toHaveBeenCalledWith();
  });
});
