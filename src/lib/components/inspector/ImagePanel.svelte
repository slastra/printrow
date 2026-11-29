<script lang="ts">
	import { editor } from '#lib/template/editor.svelte.js';
	import { MIN_CUTOFF, MAX_CUTOFF, type ImageElement } from '#lib/template/schema.js';
	import { THRESHOLD } from '#lib/template/nodes.js';
	import { rafThrottle } from '#lib/utils.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Slider } from '#lib/components/ui/slider/index.js';
	import * as Select from '#lib/components/ui/select/index.js';

	let { el }: { el: ImageElement } = $props();

	// sliders stream values while dragging; one model commit per frame is plenty
	const setCutoff = rafThrottle((v: number) => editor.update({ cutoff: v }));
</script>

<div class="space-y-1.5">
	<Label>1-bit conversion</Label>
	<Select.Root
		type="single"
		value={el.mode}
		onValueChange={(v) => editor.update({ mode: v as 'threshold' | 'dither' })}
	>
		<Select.Trigger class="w-full"
			>{el.mode === 'dither' ? 'Dither (photos)' : 'Threshold (line art)'}</Select.Trigger
		>
		<Select.Content>
			<Select.Item value="threshold">Threshold (line art)</Select.Item>
			<Select.Item value="dither">Dither (photos)</Select.Item>
		</Select.Content>
	</Select.Root>
</div>
<div class="space-y-2">
	<div class="flex items-center justify-between">
		<!-- one value, two jobs: a hard cutoff for threshold, the dither's
		     own decision point for dither, where it reads as darkness -->
		<Label>{el.mode === 'dither' ? 'Darkness' : 'Cutoff'}</Label>
		<div class="flex items-center gap-2">
			{#if el.cutoff !== THRESHOLD}
				<!-- 128 is what the printer itself uses everywhere else, and
				     it is near impossible to land on by dragging -->
				<Button
					variant="ghost"
					size="sm"
					class="h-5 px-1.5 text-xs text-muted-foreground"
					onclick={() => editor.update({ cutoff: THRESHOLD })}
				>
					Reset
				</Button>
			{/if}
			<span class="text-xs text-muted-foreground tabular-nums">{el.cutoff}</span>
		</div>
	</div>
	<Slider
		label="Threshold"
		type="single"
		value={el.cutoff}
		onValueChange={setCutoff}
		min={MIN_CUTOFF}
		max={MAX_CUTOFF}
		step={1}
	/>
	<p class="text-xs text-muted-foreground">
		{#if el.mode === 'dither'}
			Higher lays down more ink. The shift is strongest in the near-white and near-black areas,
			because dithering partly corrects itself through the midtones.
		{:else}
			Higher burns more of the image; lower keeps only the darkest parts.
		{/if}
	</p>
</div>
