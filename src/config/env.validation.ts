import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().port().default(3000),
  API_PREFIX: Joi.string().default('api/v1'),
  LOG_LEVEL: Joi.string().valid('debug', 'log', 'warn', 'error').default('debug'),
  CORS_ORIGINS: Joi.string().default(''),
  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgresql', 'postgres'] })
    .required(),
  REDIS_URL: Joi.string()
    .uri({ scheme: ['redis', 'rediss'] })
    .required(),
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.number().integer().positive().default(900),
  JWT_REFRESH_EXPIRES_IN: Joi.number().integer().positive().default(2592000),
  AUTH_RATE_LIMIT_WINDOW_SECONDS: Joi.number().integer().positive().default(60),
  AUTH_RATE_LIMIT_MAX: Joi.number().integer().positive().default(10),
  POSTGRES_USER: Joi.string().optional(),
  POSTGRES_PASSWORD: Joi.string().optional(),
  POSTGRES_DB: Joi.string().optional(),
  REDIS_PASSWORD: Joi.string().optional(),
  TENCENT_CLOUD_SECRET_ID: Joi.string().optional(),
  TENCENT_CLOUD_SECRET_KEY: Joi.string().optional(),
  COS_BUCKET: Joi.string().optional(),
  COS_REGION: Joi.string().optional(),
  COS_PRIVATE_BUCKET: Joi.string().optional(),
  COS_PUBLIC_BUCKET: Joi.string().optional(),
  COS_SIGNED_URL_EXPIRES: Joi.number().integer().min(60).max(3600).default(600),
  COS_UPLOAD_INTENT_EXPIRES: Joi.number().integer().min(60).max(3600).default(900),
  MEDIA_IMAGE_MAX_BYTES: Joi.number()
    .integer()
    .min(1)
    .max(100 * 1024 * 1024)
    .default(20 * 1024 * 1024),
});
