<script lang="ts">
    import type { PageProps } from './$types';
    import { Seo, TableOfContents } from '$lib';
    import { mobilePanel } from '$lib/mobile-panel.svelte';
    import { resolve } from '$app/paths';

    let { data }: PageProps = $props();
    let Post = $derived(data.component);
    let meta = $derived(data.meta);
    let proseEl = $state<HTMLElement>();

    const formatter = new Intl.DateTimeFormat('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });

    $effect(() => {
        mobilePanel.container = proseEl;
        mobilePanel.key = meta.title;
        return () => {
            mobilePanel.container = undefined;
            mobilePanel.key = '';
            mobilePanel.tocOpen = false;
        };
    });
</script>

<Seo
        title={meta.title}
        description={meta.description}
        keywords={(meta.keywords ?? meta.tags).join(', ')}
        image="/images/blog/{meta.image}"
        type="article"
/>

<div class="flex flex-col gap-8 lg:flex-row lg:items-start lg:gap-10">
    <article class="w-full min-w-0 max-w-[750px] flex-1">
        <a href={resolve('/blog')} class="text-sm text-secondary transition-colors hover:text-accent">
            ← Все посты
        </a>
        <header class="my-5">
            <span class="text-xs text-secondary-light">{formatter.format(new Date(meta.date))}</span>
            <h1 class="mt-3 text-2xl font-semibold text-primary sm:text-3xl">{meta.title}</h1>
            <p class="mt-3 text-base text-secondary">{meta.description}</p>
            <div class="mt-4 flex flex-wrap gap-2 text-xs text-secondary">
                {#each meta.tags as tag (tag)}
                    <span class="rounded-full border border-slate-200 px-3 py-1 dark:border-slate-700">{tag}</span>
                {/each}
            </div>
        </header>

        <div
                bind:this={proseEl}
                class="prose prose-slate dark:prose-invert prose-headings:text-primary prose-a:text-accent prose-strong:text-primary prose-code:text-code-text prose-code:break-words max-w-none prose-pre:overflow-x-auto prose-table:block prose-table:overflow-x-auto prose-img:h-auto prose-img:w-full prose-img:rounded-lg lg:prose-lg break-words"
        >
            <Post />
        </div>
    </article>

    <aside class="sticky top-8 hidden max-h-[calc(100dvh-4rem)] w-56 shrink-0 overflow-y-auto lg:block xl:w-64">
        <TableOfContents container={proseEl} key={meta.title} />
    </aside>
</div>
