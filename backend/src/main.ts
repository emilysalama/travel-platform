import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { setupApp, setupSwagger } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  setupApp(app);
  setupSwagger(app);

  // Keep idle connections open longer than the frontend's /api proxy does. With Node's
  // default 5 s, the proxy could reuse a connection the backend was just closing and the
  // request failed with ECONNRESET ("Something went wrong on our side").
  const server = app.getHttpServer();
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000; // must be longer than keepAliveTimeout

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
