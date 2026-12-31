import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 通常ビルド = 公開用の dist/ 、single = ダブルクリックで開ける1枚の HTML
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' || mode === 'lion' ? [viteSingleFile()] : [],
  build: mode === 'lion'
    ? { outDir: 'dist-lion', rollupOptions: { input: 'lion.html' } } // ライオンを回して見るページ
    : { outDir: mode === 'single' ? 'dist-single' : 'dist' },
}));
