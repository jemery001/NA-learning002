import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * 独立开发（vite dev）：base 与路由 basename 均为 /；
 * qiankun 集成：base 为 /na-learning-admin/，与「前端子应用管理」登记一致（围栏 5.3）。
 */
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: {
    alias: {
      '@': '/src',
    },
  },
  base: mode === 'development' ? '/' : '/na-learning-admin/',
  server: {
    port: 5173,
    proxy: {
      // 本地联调直接打到 Spring Boot（backend 默认 8080）
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/[name].[hash].js',
        chunkFileNames: 'assets/[name].[hash].js',
        assetFileNames: 'assets/[name].[hash].[ext]',
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    restoreMocks: true,
  },
}));
