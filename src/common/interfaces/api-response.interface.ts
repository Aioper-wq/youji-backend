export interface ApiResponse<T> {
  code: 0;
  message: 'success';
  data: T;
  request_id: string;
}
