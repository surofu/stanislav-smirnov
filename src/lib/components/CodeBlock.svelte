<script lang="ts">
	import Prism from 'prismjs';
	import 'prismjs/components/prism-clike';
	import 'prismjs/components/prism-javascript';
	import 'prismjs/components/prism-typescript';
	import 'prismjs/components/prism-kotlin';
	import 'prismjs/components/prism-bash';
	import 'prismjs/components/prism-yaml';
	import 'prismjs/components/prism-sql';
	import 'prismjs/components/prism-docker';
	import 'prismjs/components/prism-nginx';
	import type { Snippet } from 'svelte';

	let {
		children,
		lang = 'text',
		filename = ''
	}: {
		children: Snippet;
		lang?: string;
		filename?: string;
	} = $props();

	let codeEl: HTMLElement;
	let code = $state('');

	$effect(() => {
		if (codeEl) code = codeEl.textContent ?? '';
	});

	const grammar = $derived(Prism.languages[lang]);
	const highlighted = $derived(grammar ? Prism.highlight(code, grammar, lang) : code);
</script>

<div
		class="code-block my-6 overflow-hidden rounded-lg border border-slate-200 bg-[--color-code-bg] transition-colors dark:border-slate-700"
>
	<div
			class="flex items-center gap-2 border-b border-slate-200 bg-primary-bg px-4 py-2 text-sm font-medium text-secondary dark:border-slate-700"
	>
		{#if filename}
			<svg class="size-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
				<path
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
				/>
			</svg>
			<span>{filename}</span>
		{/if}
		<span class="text-xs text-secondary-light" class:ml-auto={!filename}>{lang}</span>
	</div>

	<pre class="overflow-x-auto p-4 text-sm"><code class="language-{lang}">{@html highlighted}</code
	></pre>

	<span bind:this={codeEl} class="hidden">{@render children()}</span>
</div>

<style>
	.code-block pre {
		margin: 0;
		background: transparent;
		color: var(--color-code-text);
	}

	.code-block code {
		font-family: 'JetBrains Mono', 'Fira Code', monospace;
		font-size: 0.875rem;
		line-height: 1.7;
	}

	.code-block :global(.token.comment),
	.code-block :global(.token.prolog),
	.code-block :global(.token.doctype) {
		color: var(--color-secondary-light);
		font-style: italic;
	}

	.code-block :global(.token.keyword),
	.code-block :global(.token.selector),
	.code-block :global(.token.important) {
		color: var(--color-accent);
		font-weight: 600;
	}

	.code-block :global(.token.string),
	.code-block :global(.token.attr-value) {
		color: var(--color-accent-2);
	}

	.code-block :global(.token.function),
	.code-block :global(.token.class-name) {
		color: oklch(65% 0.19 40);
	}

	.code-block :global(.token.number),
	.code-block :global(.token.boolean),
	.code-block :global(.token.constant) {
		color: oklch(65% 0.17 300);
	}

	.code-block :global(.token.punctuation),
	.code-block :global(.token.operator) {
		color: var(--color-secondary);
	}

	.code-block :global(.token.property),
	.code-block :global(.token.tag),
	.code-block :global(.token.attr-name) {
		color: oklch(65% 0.15 220);
	}
</style>
