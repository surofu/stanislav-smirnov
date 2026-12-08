import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	build: {
		minify: 'terser',
		terserOptions: {
			compress: {
				drop_console: true,
				passes: 2
			},
			mangle: { toplevel: true }
		},
		cssMinify: 'lightningcss',
		sourcemap: false,
		assetsInlineLimit: 2048
	},
	plugins: [tailwindcss(), sveltekit()]
});
