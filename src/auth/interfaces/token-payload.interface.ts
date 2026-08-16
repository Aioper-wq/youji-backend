export interface TokenPayload {
  sub: string;
  userId: string;
  sid: string;
  tokenType: 'access' | 'refresh';
}
