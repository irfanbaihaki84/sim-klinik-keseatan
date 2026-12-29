import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  db: {
    host: process.env.PGHOST || 'postgres',
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER || 'root',
    password: process.env.PGPASSWORD || '123456',
    database: process.env.PGDATABASE || 'simklinik',
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'simklinik-dev-access-secret-ganti-di-produksi',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'simklinik-dev-refresh-secret-ganti-di-produksi',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES || '2h',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES || '7d',
  },
  minio: {
    enabled: process.env.MINIO_ENABLED !== 'false',
    endPoint: process.env.MINIO_ENDPOINT || 'minio',
    port: Number(process.env.MINIO_PORT || 9000),
    useSSL: process.env.MINIO_USE_SSL === 'true',
    accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
    secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin123',
    bucket: process.env.MINIO_BUCKET || 'klinik-radiology',
  },
  corsOrigin: process.env.CORS_ORIGIN || '*',
};
