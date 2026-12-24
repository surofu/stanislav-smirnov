<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	
	interface TocItem {
		id: string;
		text: string;
		level: number;
		el: HTMLElement;
		children: TocItem[];
	}

	let {
		container,
		key = '',
		compact = false,
		onselect
	}: {
		container: HTMLElement | undefined;
		key?: string;
		compact?: boolean;
		onselect?: (id: string) => void;
	} = $props();

	let items = $state<TocItem[]>([]);
	let activeId = $state('');

	function slugify(text: string) {
		return text
			.toLowerCase()
			.replace(/[^a-zа-яё0-9\s-]/gi, '')
			.trim()
			.replace(/\s+/g, '-')
			.slice(0, 60);
	}

	$effect(() => {
		if (!container || !key) return;

		const headings = Array.from(container.querySelectorAll<HTMLElement>('h2, h3'));
		const usedIds = new SvelteSet<string>();
		const flat: TocItem[] = headings.map((el) => {
			const text = (el.textContent ?? '').trim();
			const base = slugify(text) || 'section';
			let id = base;
			let i = 2;
			while (usedIds.has(id)) id = `${base}-${i++}`;
			usedIds.add(id);
			el.id = id;
			return { id, text, level: Number(el.tagName[1]), el, children: [] };
		});

		const tree: TocItem[] = [];
		let currentH2: TocItem | null = null;
		for (const item of flat) {
			if (item.level === 2) {
				tree.push(item);
				currentH2 = item;
			} else if (currentH2) {
				currentH2.children.push(item);
			} else {
				tree.push(item);
			}
		}
		items = tree;

		let pendingHash = '';

		function updateActive() {
			let current = '';
			for (const item of flat) {
				if (item.el.getBoundingClientRect().top <= 140) current = item.id;
			}
			activeId = current || (flat[0]?.id ?? '');

			if (pendingHash) {
				if (current === pendingHash) pendingHash = '';
				return;
			}
			if (compact) return;

			const next = current ? `#${encodeURIComponent(current)}` : '';
			if (window.location.hash !== next) {
				history.replaceState(
					history.state,
					'',
					window.location.pathname + window.location.search + next
				);
			}
		}

		let stopHashScroll: (() => void) | undefined;

		if (!compact) {
			let hash = '';
			try {
				hash = decodeURIComponent(window.location.hash.slice(1));
			} catch {
				hash = '';
			}

			if (hash && flat.some((item) => item.id === hash)) {
				pendingHash = hash;
				let stopped = false;
				const images = Array.from(container.querySelectorAll('img'));
				const onImageSettled = () => {
					if (images.every((img) => img.complete)) {
						requestAnimationFrame(() => {
							if (!stopped) scrollToHash();
						});
					}
				};
				const scrollToHash = () => {
					stop();
					const el = document.getElementById(hash);
					if (!el) return;
					const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
					if (Math.abs(el.getBoundingClientRect().top - margin) >= 2) {
						pendingHash = hash;
						el.scrollIntoView({ behavior: 'smooth', block: 'start' });
					} else {
						pendingHash = '';
					}
				};
				const stop = () => {
					if (stopped) return;
					stopped = true;
					pendingHash = '';
					clearTimeout(timeout);
					for (const img of images) {
						img.removeEventListener('load', onImageSettled);
						img.removeEventListener('error', onImageSettled);
					}
					window.removeEventListener('wheel', stop);
					window.removeEventListener('touchstart', stop);
					window.removeEventListener('keydown', stop);
				};
				const timeout = setTimeout(scrollToHash, 3000);

				for (const img of images) {
					img.loading = 'eager';
					img.addEventListener('load', onImageSettled);
					img.addEventListener('error', onImageSettled);
				}
				window.addEventListener('wheel', stop, { passive: true });
				window.addEventListener('touchstart', stop, { passive: true });
				window.addEventListener('keydown', stop);
				onImageSettled();
				stopHashScroll = stop;
			}
		}

		updateActive();
		window.addEventListener('scroll', updateActive, { passive: true });
		window.addEventListener('resize', updateActive);
		return () => {
			stopHashScroll?.();
			window.removeEventListener('scroll', updateActive);
			window.removeEventListener('resize', updateActive);
		};
	});
</script>

<nav aria-label="Оглавление" class="text-sm mt-12">
	{#if !compact}
		<p class="mb-3 text-xs font-semibold uppercase tracking-wider text-secondary-light">
			Оглавление
		</p>
	{/if}
	<ul class="space-y-1 border-l border-slate-200 dark:border-slate-700">
		{#each items as item (item.id)}
			<li>
				<a
					href="#{item.id}"
					onclick={(e) => {
						if (onselect) {
							e.preventDefault();
							onselect(item.id);
						}
					}}
					class="-ml-px block border-l-2 py-1 pl-3 pr-2 transition-colors {activeId === item.id
						? 'toc-active border-accent font-medium text-accent'
						: 'border-transparent text-secondary hover:text-accent'}"
				>{item.text}</a
				>
				{#if item.children.length}
					<ul class="ml-3 space-y-0.5 border-l border-slate-200 dark:border-slate-700">
						{#each item.children as child (child.id)}
							<li>
								<a
									href="#{child.id}"
									onclick={(e) => {
										if (onselect) {
											e.preventDefault();
											onselect(child.id);
										}
									}}
									class="-ml-px block border-l-2 py-0.5 pl-3 pr-2 text-xs transition-colors {activeId ===
									child.id
										? 'toc-active border-accent font-medium text-accent'
										: 'border-transparent text-secondary-light hover:text-accent'}"
								>{child.text}</a
								>
							</li>
						{/each}
					</ul>
				{/if}
			</li>
		{/each}
	</ul>
</nav>
