import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// 打包成單一 index.html，可直接雙擊打開或發佈
export default defineConfig({ base: './', assetsInclude: ['**/*.bin'], plugins: [viteSingleFile()], build: { target: 'es2022', chunkSizeWarningLimit: 4000 } });
