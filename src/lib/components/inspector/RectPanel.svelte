<script lang="ts">
	import { editor } from '#lib/template/editor.svelte.js';
	import {
		BORDER_STYLES,
		MIN_THICKNESS,
		MAX_THICKNESS,
		MAX_RADIUS,
		type BorderStyle,
		type RectElement
	} from '#lib/template/schema.js';
	import { rafThrottle } from '#lib/utils.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { Slider } from '#lib/components/ui/slider/index.js';
	import * as Select from '#lib/components/ui/select/index.js';

	let { el }: { el: RectElement } = $props();

	// sliders stream values while dragging; one model commit per frame is plenty
	const setThickness = rafThrottle((v: number) => editor.update({ thickness: v }));
	const setRadius = rafThrottle((v: number) => editor.update({ radius: v }));
</script>

<div class="flex items-center justify-between">
	<Label for="solid">Solid fill</Label>
	<Switch id="solid" checked={el.solid} onCheckedChange={(v) => editor.update({ solid: v })} />
</div>
{#if !el.solid}
	<div class="space-y-2">
		<div class="flex items-center justify-between">
			<Label>Border thickness</Label>
			<span class="text-xs text-muted-foreground tabular-nums">{el.thickness}</span>
		</div>
		<Slider
			label="Thickness"
			type="single"
			value={el.thickness}
			onValueChange={setThickness}
			min={MIN_THICKNESS}
			max={MAX_THICKNESS}
			step={1}
		/>
	</div>
	<div class="space-y-1.5">
		<Label>Border style</Label>
		<Select.Root
			type="single"
			value={el.borderStyle}
			onValueChange={(v) => editor.update({ borderStyle: v as BorderStyle })}
		>
			<Select.Trigger class="w-full capitalize">{el.borderStyle}</Select.Trigger>
			<Select.Content>
				{#each BORDER_STYLES as style (style)}
					<Select.Item value={style} class="capitalize">{style}</Select.Item>
				{/each}
			</Select.Content>
		</Select.Root>
	</div>
{/if}
<div class="space-y-2">
	<div class="flex items-center justify-between">
		<Label>Corner radius</Label>
		<span class="text-xs text-muted-foreground tabular-nums">{el.radius}</span>
	</div>
	<Slider
		label="Corner radius"
		type="single"
		value={el.radius}
		onValueChange={setRadius}
		min={0}
		max={MAX_RADIUS}
		step={1}
	/>
</div>
