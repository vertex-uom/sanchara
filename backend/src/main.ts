import './load-env.js';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Comma-separated list of front-end addresses allowed to call the API from a browser.
  const corsOrigins = (process.env['CORS_ORIGIN'] ?? 'http://localhost:3001,http://backoffice.localhost:3001')
    .split(',')
    .map((origin) => origin.trim());
  app.enableCors({ origin: corsOrigins, credentials: true });
  configureApp(app);
  await app.listen(process.env['PORT'] ?? 4000);
}
await bootstrap();
