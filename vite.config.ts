import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 相对路径便于部署到 GitHub Pages 的任意仓库子路径
  base: './',
  build: {
    outDir: 'dist',
    assetsInlineLimit: 4096,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
