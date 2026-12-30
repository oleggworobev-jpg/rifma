import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Для GitHub Pages проект публикуется в подкаталог /rifma/.
// В dev-режиме удобнее корень; при необходимости base можно переопределить
// переменной окружения BASE_PATH (например, для своего домена: BASE_PATH=/).
const basePath = process.env.BASE_PATH ?? '/rifma/';

export default defineConfig(({ mode }) => ({
  base: mode === 'development' ? '/' : basePath,
  plugins: [react(), tailwindcss()],
  worker: { format: 'es' },
  server: { port: 5173, host: true },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 30_000,
  },
}));
