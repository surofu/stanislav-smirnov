<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { afterNavigate } from '$app/navigation';
	import ThemeToggle from '$lib/components/ThemeToggle.svelte';
	import TableOfContents from './TableOfContents.svelte';
	import { mobilePanel } from '$lib/mobile-panel.svelte';
	import type { StaticRouteId } from '$lib/types';

	interface NavItem {
		label: string;
		href: StaticRouteId;
	}

	const homeItem: NavItem = { label: 'Главная', href: '/' };
	const navItems: NavItem[] = [
		{ label: 'Блог', href: '/blog' },
		{ label: 'Проекты', href: '/projects' },
		{ label: 'Контакты', href: '/contacts' }
	];
	const allItems = [homeItem, ...navItems];

	const iconButton =
		'flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-slate-200 text-primary transition-colors hover:border-accent hover:text-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none dark:border-slate-700';
	const panel =
		'absolute inset-x-0 top-full h-[calc(100dvh-3.25rem-env(safe-area-inset-top))] bg-primary-bg transition-[translate,opacity,visibility] duration-300 ease-out';

	let linkEls = $state<Record<string, HTMLAnchorElement>>({});
	let navEl = $state<HTMLElement>();
	let animate = $state(false);
	let indicatorLeft = $state(0);
	let indicatorWidth = $state(0);
	let ready = $state(false);
	let mobileOpen = $state(false);
	let visible = $state(true);
	let lastY = 0;
	let programmaticScroll = false;
	let scrollIdleTimer: ReturnType<typeof setTimeout> | undefined;
	let scrollMaxTimer: ReturnType<typeof setTimeout> | undefined;
	let listEl = $state<HTMLDivElement>();
	let pathname = $derived(page.url.pathname);

	function isActive(href: StaticRouteId) {
		const resolved = resolve(href);
		if (href === '/') return pathname === resolved;
		return pathname === resolved || pathname.startsWith(`${resolved}/`);
	}

	function updateIndicator() {
		const active = allItems.find((item) => isActive(item.href));
		const el = active && linkEls[active.href];
		if (!el) {
			ready = false;
			return;
		}
		indicatorLeft = el.offsetLeft;
		indicatorWidth = el.offsetWidth;
		ready = true;
	}

	function closePanels() {
		mobileOpen = false;
		mobilePanel.tocOpen = false;
	}

	function onResize() {
		if (window.matchMedia('(min-width: 40rem)').matches) closePanels();
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') closePanels();
	}

	function stopProgrammaticScroll() {
		programmaticScroll = false;
		clearTimeout(scrollIdleTimer);
		clearTimeout(scrollMaxTimer);
		lastY = window.scrollY;
		visible = true;
	}

	function onScroll() {
		const y = window.scrollY;
		if (programmaticScroll) {
			lastY = y;
			clearTimeout(scrollIdleTimer);
			scrollIdleTimer = setTimeout(stopProgrammaticScroll, 120);
			return;
		}
		if (mobileOpen || mobilePanel.tocOpen) {
			lastY = y;
			return;
		}
		if (y < 80) {
			visible = true;
		} else if (y > lastY + 6) {
			visible = false;
		} else if (y < lastY - 6) {
			visible = true;
		}
		lastY = y;
	}

	$effect(() => {
		updateIndicator();
	});

	$effect(() => {
		if (!navEl) return;
		const observer = new ResizeObserver(updateIndicator);
		observer.observe(navEl);
		for (const el of Object.values(linkEls)) observer.observe(el);
		let frame = requestAnimationFrame(() => {
			frame = requestAnimationFrame(() => (animate = true));
		});
		return () => {
			observer.disconnect();
			cancelAnimationFrame(frame);
		};
	});

	$effect(() => {
		lastY = window.scrollY;
		window.addEventListener('scroll', onScroll, { passive: true });
		return () => {
			window.removeEventListener('scroll', onScroll);
			clearTimeout(scrollIdleTimer);
			clearTimeout(scrollMaxTimer);
		};
	});

	$effect(() => {
		document.body.style.overflow = mobileOpen || mobilePanel.tocOpen ? 'hidden' : '';
		return () => {
			document.body.style.overflow = '';
		};
	});

	$effect(() => {
		if (mobilePanel.tocOpen && listEl) {
			listEl.querySelector('.toc-active')?.scrollIntoView({ block: 'nearest' });
		}
	});

	afterNavigate(() => {
		closePanels();
		stopProgrammaticScroll();
	});

	function toggleMenu() {
		mobileOpen = !mobileOpen;
		mobilePanel.tocOpen = false;
		if (mobileOpen) visible = true;
	}

	function toggleToc() {
		mobilePanel.tocOpen = !mobilePanel.tocOpen;
		mobileOpen = false;
		if (mobilePanel.tocOpen) visible = true;
	}

	function selectChapter(id: string) {
		mobilePanel.tocOpen = false;
		document.body.style.overflow = '';
		visible = true;
		programmaticScroll = true;
		lastY = window.scrollY;
		clearTimeout(scrollIdleTimer);
		clearTimeout(scrollMaxTimer);
		scrollMaxTimer = setTimeout(stopProgrammaticScroll, 3000);
		requestAnimationFrame(() => {
			const target = document.getElementById(id);
			if (target) {
				target.scrollIntoView({ behavior: 'smooth', block: 'start' });
				history.replaceState(history.state, '', `#${id}`);
			}
			clearTimeout(scrollIdleTimer);
			scrollIdleTimer = setTimeout(stopProgrammaticScroll, 120);
		});
	}
</script>

<svelte:window onresize={onResize} onkeydown={onKeydown} />

<header
	class="fixed inset-x-0 top-0 z-40 hidden border-b border-slate-200 bg-primary-bg/90 pt-[env(safe-area-inset-top)] backdrop-blur transition-transform duration-300 ease-out sm:block dark:border-slate-700 {visible
		? 'translate-y-0'
		: '-translate-y-full'}"
	>
	<div class="mx-auto flex h-[3.25rem] w-full max-w-[1100px] items-center gap-6 px-8">
		<nav bind:this={navEl} class="relative flex h-full flex-1 items-center gap-6">
			{#each allItems as item (item.href)}
				<a
					href={resolve(item.href)}
					bind:this={linkEls[item.href]}
					aria-current={isActive(item.href) ? 'page' : undefined}
					class={[
						'flex h-full items-center text-sm font-medium text-nowrap transition-colors hover:text-accent focus-visible:text-accent',
						item.href === '/' && 'mr-auto',
						isActive(item.href) ? 'text-accent' : 'text-secondary'
					]}
					>
					{item.label}
				</a>
			{/each}
			<span
				class={[
					'pointer-events-none absolute -bottom-px h-0.5 rounded-full bg-accent',
					animate && 'transition-all duration-300 ease-out',
					!ready && 'opacity-0'
				]}
				style="left: {indicatorLeft}px; width: {indicatorWidth}px;"
				></span>
		</nav>

		<ThemeToggle />
	</div>
</header>

<header
	class="fixed inset-x-0 top-0 z-40 transition-transform duration-300 ease-out sm:hidden {visible
		? 'translate-y-0'
		: '-translate-y-full'}"
	>
	<div
		class="border-b border-slate-200 bg-primary-bg/95 pt-[env(safe-area-inset-top)] backdrop-blur dark:border-slate-700"
		>
		<div class="flex h-[3.25rem] items-center justify-between gap-2 px-4">
			<a href={resolve(homeItem.href)} class="text-sm font-medium text-nowrap text-primary">
				{homeItem.label}
			</a>

			<div class="flex items-center gap-2">
				{#if mobilePanel.key}
					<button
						type="button"
						onclick={toggleToc}
						aria-expanded={mobilePanel.tocOpen}
						aria-label={mobilePanel.tocOpen ? 'Закрыть оглавление' : 'Открыть оглавление'}
						class={iconButton}
						>
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							class="h-4 w-4"
							aria-hidden="true"
							>
							{#if mobilePanel.tocOpen}
								<path d="M6 6l12 12M18 6L6 18" />
							{:else}
								<path d="M9 6h11M9 12h11M9 18h11" />
								<circle cx="4.5" cy="6" r="1" fill="currentColor" stroke="none" />
								<circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" />
								<circle cx="4.5" cy="18" r="1" fill="currentColor" stroke="none" />
							{/if}
						</svg>
					</button>
				{/if}

				<button
					type="button"
					onclick={toggleMenu}
					aria-label={mobileOpen ? 'Закрыть меню' : 'Открыть меню'}
					aria-expanded={mobileOpen}
					class={iconButton}
					>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						class="h-4 w-4"
						aria-hidden="true"
						>
						{#if mobileOpen}
							<path d="M6 6l12 12M18 6L6 18" />
						{:else}
							<path d="M4 7h16M4 12h16M4 17h16" />
						{/if}
					</svg>
				</button>
			</div>
		</div>
	</div>

	<div
		class={[
			panel,
			mobileOpen ? 'visible translate-x-0 opacity-100' : 'invisible translate-x-full opacity-0'
		]}
		inert={!mobileOpen}
		>
		<nav class="flex h-full flex-col overflow-y-auto px-4 pt-2 pb-8">
			{#each allItems as item (item.href)}
				<a
					href={resolve(item.href)}
					onclick={closePanels}
					aria-current={isActive(item.href) ? 'page' : undefined}
					class={[
						'py-2 text-sm font-medium transition-colors hover:text-accent dark:border-slate-700',
						isActive(item.href) ? 'text-accent' : 'text-secondary'
					]}
					>
					{item.label}
				</a>
			{/each}

			<div class="flex items-center justify-between pt-2 mt-2 border-t border-slate-200 dark:border-slate-700">
				<span class="text-secondary">Тема</span>
				<ThemeToggle />
			</div>
		</nav>
	</div>

	<div
		class={[
			panel,
			mobilePanel.tocOpen
			? 'visible translate-x-0 opacity-100'
			: 'invisible translate-x-full opacity-0'
		]}
		inert={!mobilePanel.tocOpen}
		>
		<div bind:this={listEl} class="h-full overflow-y-auto px-4 pt-4 pb-8">
			<p class="mb-3 text-xs font-semibold tracking-wider text-secondary-light uppercase">
				Оглавление
			</p>
			<TableOfContents
				container={mobilePanel.container}
				key={mobilePanel.key}
				compact
				onselect={selectChapter}
				/>
		</div>
	</div>
</header>
