import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import COS from 'cos-nodejs-sdk-v5';

export interface CosObjectHead {
  contentType: string | null;
  contentLength: number | null;
  requestId: string | null;
}

@Injectable()
export class CosService {
  private client: COS | null = null;

  constructor(private readonly configService: ConfigService) {}

  isConfigured(): boolean {
    return Boolean(
      this.configService.get<string>('TENCENT_CLOUD_SECRET_ID') &&
      this.configService.get<string>('TENCENT_CLOUD_SECRET_KEY') &&
      this.getBucket() &&
      this.configService.get<string>('COS_REGION'),
    );
  }

  createSignedUploadUrl(key: string, expiresIn: number): string {
    return this.getClient().getObjectUrl({
      Bucket: this.getBucketOrThrow(),
      Region: this.getRegionOrThrow(),
      Key: key,
      Method: 'PUT',
      Sign: true,
      Expires: expiresIn,
    });
  }

  createSignedReadUrl(key: string, expiresIn: number): string {
    return this.getClient().getObjectUrl({
      Bucket: this.getBucketOrThrow(),
      Region: this.getRegionOrThrow(),
      Key: key,
      Method: 'GET',
      Sign: true,
      Expires: expiresIn,
    });
  }

  async headObject(key: string): Promise<CosObjectHead> {
    const result = await this.getClient().headObject({
      Bucket: this.getBucketOrThrow(),
      Region: this.getRegionOrThrow(),
      Key: key,
    });
    const headers = result.headers as Record<string, string | string[] | undefined> | undefined;
    return {
      contentType: this.firstHeader(headers, 'content-type'),
      contentLength: this.parseContentLength(this.firstHeader(headers, 'content-length')),
      requestId: result.RequestId ?? null,
    };
  }

  async downloadObject(key: string): Promise<Buffer> {
    const result = await this.getClient().getObject({
      Bucket: this.getBucketOrThrow(),
      Region: this.getRegionOrThrow(),
      Key: key,
    });
    return result.Body;
  }

  async putObject(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.getClient().putObject({
      Bucket: this.getBucketOrThrow(),
      Region: this.getRegionOrThrow(),
      Key: key,
      Body: body,
      ContentLength: body.length,
      ContentType: contentType,
      ACL: 'private',
    });
  }

  async deleteObject(key: string): Promise<void> {
    await this.getClient().deleteObject({
      Bucket: this.getBucketOrThrow(),
      Region: this.getRegionOrThrow(),
      Key: key,
    });
  }

  private getClient(): COS {
    if (this.client) {
      return this.client;
    }
    const secretId = this.configService.get<string>('TENCENT_CLOUD_SECRET_ID');
    const secretKey = this.configService.get<string>('TENCENT_CLOUD_SECRET_KEY');
    if (
      !secretId ||
      !secretKey ||
      !this.getBucket() ||
      !this.configService.get<string>('COS_REGION')
    ) {
      throw new ServiceUnavailableException('腾讯云 COS 尚未配置，当前不能处理媒体');
    }
    this.client = new COS({
      SecretId: secretId,
      SecretKey: secretKey,
      Timeout: 15_000,
      ForceSignHost: true,
    });
    return this.client;
  }

  private getBucket(): string | undefined {
    return (
      this.configService.get<string>('COS_PRIVATE_BUCKET') ||
      this.configService.get<string>('COS_BUCKET')
    );
  }

  private getBucketOrThrow(): string {
    const bucket = this.getBucket();
    if (!bucket) {
      throw new ServiceUnavailableException('COS_PRIVATE_BUCKET 或 COS_BUCKET 未配置');
    }
    return bucket;
  }

  private getRegionOrThrow(): string {
    const region = this.configService.get<string>('COS_REGION');
    if (!region) {
      throw new ServiceUnavailableException('COS_REGION 未配置');
    }
    return region;
  }

  private firstHeader(
    headers: Record<string, string | string[] | undefined> | undefined,
    key: string,
  ): string | null {
    const value = headers?.[key] ?? headers?.[key.toLowerCase()];
    if (Array.isArray(value)) {
      return value.at(0) ?? null;
    }
    return value ?? null;
  }

  private parseContentLength(value: string | null): number | null {
    if (!value) {
      return null;
    }
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
  }
}
