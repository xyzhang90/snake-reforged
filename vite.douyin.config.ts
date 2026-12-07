import { defineConfig } from 'vite';

// 抖音小游戏：打包成单文件 IIFE，输出到 douyin/game.js
export default defineConfig({
  base: './',
  build: {
    outDir: 'douyin',
    emptyOutDir: false,
    target: 'es2017',
    lib: {
      entry: 'douyin/src/main.ts',
      formats: ['iife'],
      name: 'SnakeDouyin',
      fileName: () => 'game.js',
    },
  },
});
