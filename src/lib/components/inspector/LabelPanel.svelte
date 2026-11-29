<script lang="ts">
	import { editor } from '#lib/template/editor.svelte.js';
	import { STOCK_COLORS } from '#lib/template/schema.js';
	import { rafThrottle } from '#lib/utils.js';
	import { printableWidthMm, type PrintDirection } from '#lib/printer/models.js';
	import MediaSelect from '../MediaSelect.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Slider } from '#lib/components/ui/slider/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';

	/** The label itself: its size, feed direction, and the stock it is printed on. */

	// sliders stream values while dragging; one model commit per frame is plenty
	const setStockRadius = rafThrottle((v: number) => editor.setStockRadius(v));
</script>

<div class="space-y-4">
	<div class="space-y-1.5">
		<Label>Size</Label>
		<MediaSelect />
	</div>

	{#if editor.model.features.direction}
		<div class="space-y-1.5">
			<Label>Feed direction</Label>
			<ToggleGroup.Root
				type="single"
				variant="outline"
				size="sm"
				class="w-full"
				value={editor.template.printDirection}
				onValueChange={(v) => v && editor.setPrintDirection(v as PrintDirection)}
			>
				<ToggleGroup.Item value="top" class="flex-1 text-xs">Top edge</ToggleGroup.Item>
				<ToggleGroup.Item value="left" class="flex-1 text-xs">Left edge</ToggleGroup.Item>
			</ToggleGroup.Root>
			<p class="text-xs text-muted-foreground">
				Which edge of the label leaves the {editor.model.name} first, so it decides which side has to
				fit across its {printableWidthMm(editor.model)} mm head. Currently that is the {editor
					.template.printDirection === 'left'
					? 'height'
					: 'width'}. Get it wrong and the label prints a quarter turn off.
			</p>
		</div>
	{/if}

	<div class="space-y-1.5">
		<Label>Stock color</Label>
		<div class="flex flex-wrap gap-1.5">
			{#each STOCK_COLORS as c (c.value)}
				<button
					class="size-7 cursor-pointer rounded-md border transition-transform hover:scale-105
						{editor.template.stockColor === c.value ? 'border-ring ring-2 ring-ring/40' : 'border-border'}"
					style="background: {c.value}"
					title={c.label}
					aria-label={c.label}
					aria-pressed={editor.template.stockColor === c.value}
					onclick={() => editor.setStockColor(c.value)}
				></button>
			{/each}
		</div>
	</div>

	<div class="space-y-2">
		<div class="flex items-center justify-between">
			<Label>Corner rounding</Label>
			<span class="text-xs text-muted-foreground tabular-nums">
				{editor.template.stockRadius === 0
					? 'square'
					: editor.isRound
						? `\u2300 ${editor.diameterMm} mm`
						: editor.template.stockRadius === 50
							? // full rounding uses the short axis up entirely: a circle on
								// square stock, a stadium on anything else
								'pill'
							: `${editor.template.stockRadius}%`}
			</span>
		</div>
		<Slider
			label="Corner rounding"
			type="single"
			value={editor.template.stockRadius}
			onValueChange={setStockRadius}
			min={0}
			max={50}
			step={1}
		/>
		<div class="flex gap-1">
			{#each [{ label: 'Square', pct: 0 }, { label: 'Rounded', pct: 8 }] as preset (preset.pct)}
				<Button
					variant={editor.template.stockRadius === preset.pct ? 'secondary' : 'ghost'}
					size="sm"
					class="flex-1 text-xs"
					onclick={() => editor.setStockRadius(preset.pct)}
				>
					{preset.label}
				</Button>
			{/each}
			<!-- Round squares the media as well as maxing the rounding: at 50% a
			     non-square label is a stadium, so the shape has to change with it -->
			<Button
				variant={editor.isRound ? 'secondary' : 'ghost'}
				size="sm"
				class="flex-1 text-xs"
				onclick={() => editor.makeRound()}
			>
				Round
			</Button>
		</div>
		{#if editor.isRound}
			<p class="text-xs text-muted-foreground">
				Squared to a {editor.diameterMm} mm circle, centered across the head. Round stock is sold by its
				carrier, so a 50 mm round label is a circle cut inside a 50 mm square.
				{#if printableWidthMm(editor.model) < editor.diameterMm}
					Only {printableWidthMm(editor.model)} mm of it crosses the {editor.model.name}'s head.
				{/if}
				Set the exact cut diameter under Size if it is smaller.
			</p>
		{/if}
	</div>

	<p class="text-xs text-muted-foreground">
		Color and shape are preview only: they describe the stock in the printer. The head prints the
		same dots either way, so anything in a cut-away corner lands off the label.
	</p>
</div>
