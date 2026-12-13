import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // Older system web views on macOS and Linux need a conservative target.
  build: { target: ['es2022', 'safari16'] },
  server: { port: 5173, strictPort: true },
  test: { include: ['tests/**/*.test.ts'] },
});
