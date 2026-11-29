<script lang="ts">
	import { editor } from '#lib/template/editor.svelte.js';
	import { MIN_STROKE, MAX_STROKE, type IconElement } from '#lib/template/schema.js';
	import { rafThrottle, cn } from '#lib/utils.js';
	import IconPicker from '../IconPicker.svelte';
	import { buttonVariants } from '#lib/components/ui/button/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Slider } from '#lib/components/ui/slider/index.js';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';

	let {
		el,
		/** Whether the icon search is open, so a canvas double-click can open it. */
		pickerOpen = $bindable(false)
	}: { el: IconElement; pickerOpen?: boolean } = $props();

	// sliders stream values while dragging; one model commit per frame is plenty
	const setStroke = rafThrottle((v: number) => editor.update({ strokeWidth: v }));
</script>

<div class="space-y-1.5">
	<Label>Icon</Label>
	<IconPicker
		bind:open={pickerOpen}
		selected={el.name}
		onselect={(name) => editor.update({ name })}
	>
		{#snippet trigger({ props })}
			<button
				{...props}
				class={cn(
					buttonVariants({ variant: 'outline' }),
					'w-full cursor-pointer justify-between overflow-hidden text-sm font-normal'
				)}
			>
				<span class="min-w-0 truncate first-letter:uppercase">
					{el.name.replace(/-/g, ' ')}
				</span>
				<ChevronDownIcon class="size-3.5 shrink-0 text-muted-foreground" />
			</button>
		{/snippet}
	</IconPicker>
</div>
<div class="space-y-2">
	<div class="flex items-center justify-between">
		<Label>Stroke weight</Label>
		<span class="text-xs text-muted-foreground tabular-nums">{el.strokeWidth}</span>
	</div>
	<Slider
		label="Stroke width"
		type="single"
		value={el.strokeWidth}
		onValueChange={setStroke}
		min={MIN_STROKE}
		max={MAX_STROKE}
		step={0.5}
	/>
	<p class="text-xs text-muted-foreground">
		Heavier strokes hold up better at small sizes on thermal paper.
	</p>
</div>
