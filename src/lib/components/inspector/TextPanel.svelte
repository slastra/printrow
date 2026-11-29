<script lang="ts">
	import { editor } from '#lib/template/editor.svelte.js';
	import {
		FONTS,
		MIN_FONT_SIZE,
		MAX_FONT_SIZE,
		MIN_LINE_HEIGHT,
		MAX_LINE_HEIGHT,
		MIN_LETTER_SPACING,
		MAX_LETTER_SPACING,
		type FontKey,
		type TextElement,
		type TextSizing
	} from '#lib/template/schema.js';
	import { rafThrottle } from '#lib/utils.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { Slider } from '#lib/components/ui/slider/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import BoldIcon from '@lucide/svelte/icons/bold';
	import ItalicIcon from '@lucide/svelte/icons/italic';
	import UnderlineIcon from '@lucide/svelte/icons/underline';
	import AlignLeftIcon from '@lucide/svelte/icons/align-left';
	import AlignCenterIcon from '@lucide/svelte/icons/align-center';
	import AlignRightIcon from '@lucide/svelte/icons/align-right';
	import AlignStartHorizontalIcon from '@lucide/svelte/icons/align-start-horizontal';
	import AlignCenterHorizontalIcon from '@lucide/svelte/icons/align-center-horizontal';
	import AlignEndHorizontalIcon from '@lucide/svelte/icons/align-end-horizontal';

	let {
		el,
		/** The text box, so a canvas double-click can focus it. */
		field = $bindable(null)
	}: { el: TextElement; field?: HTMLTextAreaElement | null } = $props();

	// sliders stream values while dragging; one model commit per frame is plenty
	const setFontSize = rafThrottle((v: number) => editor.update({ fontSize: v }));
	const setLineHeight = rafThrottle((v: number) => editor.update({ lineHeight: v }));
	const setLetterSpacing = rafThrottle((v: number) => editor.update({ letterSpacing: v }));

	function int(value: string, fallback: number): number {
		const n = Math.round(Number(value));
		return Number.isFinite(n) ? n : fallback;
	}

	const aligns = [
		{ value: 'left', icon: AlignLeftIcon },
		{ value: 'center', icon: AlignCenterIcon },
		{ value: 'right', icon: AlignRightIcon }
	] as const;

	// same icon family the canvas toolbar uses for aligning elements, so the
	// two "align" gestures read as the same idea at different scopes
	const vAligns = [
		{ value: 'top', icon: AlignStartHorizontalIcon, label: 'Top' },
		{ value: 'middle', icon: AlignCenterHorizontalIcon, label: 'Middle' },
		{ value: 'bottom', icon: AlignEndHorizontalIcon, label: 'Bottom' }
	] as const;
</script>

<div class="space-y-1.5">
	<Label for="el-text">Text</Label>
	<Textarea
		id="el-text"
		bind:ref={field}
		rows={3}
		placeholder={'{{name}}'}
		value={el.text}
		oninput={(e) => editor.update({ text: e.currentTarget.value })}
	/>
	<p class="text-xs text-muted-foreground">Supports {'{{var}}'} placeholders.</p>
</div>
<div class="space-y-1.5">
	<Label>Font</Label>
	<Select.Root
		type="single"
		value={el.font}
		onValueChange={(v) => v && editor.update({ font: v as FontKey })}
	>
		<Select.Trigger class="w-full">
			{FONTS.find((f) => f.key === el.font)?.label}
		</Select.Trigger>
		<Select.Content>
			{#each FONTS as f (f.key)}
				<Select.Item value={f.key}>
					<span style="font-family: {f.stack}">{f.label}</span>
				</Select.Item>
			{/each}
		</Select.Content>
	</Select.Root>
</div>
<div class="space-y-2">
	<div class="flex items-center justify-between">
		<Label for="font-size">Font size</Label>
		<Input
			id="font-size"
			type="number"
			class="h-7 w-16 text-right text-xs"
			min={MIN_FONT_SIZE}
			max={MAX_FONT_SIZE}
			value={el.fontSize}
			disabled={el.sizing === 'fill'}
			oninput={(e) => editor.update({ fontSize: int(e.currentTarget.value, el.fontSize) })}
		/>
	</div>
	<Slider
		label="Font size"
		type="single"
		value={el.fontSize}
		onValueChange={setFontSize}
		min={MIN_FONT_SIZE}
		max={MAX_FONT_SIZE}
		step={1}
		disabled={el.sizing === 'fill'}
	/>
</div>
<div class="space-y-1.5">
	<Label>Style</Label>
	<ToggleGroup.Root
		type="multiple"
		variant="outline"
		value={[el.bold && 'bold', el.italic && 'italic', el.underline && 'underline'].filter(
			(s): s is string => Boolean(s)
		)}
		onValueChange={(v) =>
			editor.update({
				bold: v.includes('bold'),
				italic: v.includes('italic'),
				underline: v.includes('underline')
			})}
	>
		<ToggleGroup.Item value="bold" aria-label="Bold"><BoldIcon /></ToggleGroup.Item>
		<ToggleGroup.Item value="italic" aria-label="Italic"><ItalicIcon /></ToggleGroup.Item>
		<ToggleGroup.Item value="underline" aria-label="Underline">
			<UnderlineIcon />
		</ToggleGroup.Item>
	</ToggleGroup.Root>
</div>
<div class="space-y-1.5">
	<Label>Align</Label>
	<!-- stacked, not one row of six: the sidebar is too narrow for six
	     icon buttons, and a fixed two rows reads more steadily than a
	     wrap that reflows with the panel width -->
	<div class="flex flex-col gap-1">
		<div class="flex gap-1">
			{#each aligns as a (a.value)}
				<Button
					variant={el.align === a.value ? 'secondary' : 'ghost'}
					size="icon"
					title="Align {a.value}"
					aria-label="Align {a.value}"
					aria-pressed={el.align === a.value}
					onclick={() => editor.update({ align: a.value })}
				>
					<a.icon />
				</Button>
			{/each}
		</div>
		<div class="flex gap-1">
			{#each vAligns as v (v.value)}
				<Button
					variant={el.verticalAlign === v.value ? 'secondary' : 'ghost'}
					size="icon"
					title="Align {v.label.toLowerCase()}"
					aria-label="Align {v.label.toLowerCase()}"
					aria-pressed={el.verticalAlign === v.value}
					onclick={() => editor.update({ verticalAlign: v.value })}
				>
					<v.icon />
				</Button>
			{/each}
		</div>
	</div>
</div>
<div class="space-y-2">
	<div class="flex items-center justify-between">
		<Label>Line height</Label>
		<span class="text-xs text-muted-foreground tabular-nums">
			{el.lineHeight.toFixed(2)}
		</span>
	</div>
	<Slider
		label="Line height"
		type="single"
		value={el.lineHeight}
		onValueChange={setLineHeight}
		min={MIN_LINE_HEIGHT}
		max={MAX_LINE_HEIGHT}
		step={0.05}
	/>
</div>
<div class="space-y-2">
	<div class="flex items-center justify-between">
		<Label>Letter spacing</Label>
		<span class="text-xs text-muted-foreground tabular-nums">
			{el.letterSpacing > 0 ? '+' : ''}{el.letterSpacing}
		</span>
	</div>
	<Slider
		label="Letter spacing"
		type="single"
		value={el.letterSpacing}
		onValueChange={setLetterSpacing}
		min={MIN_LETTER_SPACING}
		max={MAX_LETTER_SPACING}
		step={1}
	/>
</div>
<div class="space-y-1.5">
	<Label>Text sizing</Label>
	<ToggleGroup.Root
		type="single"
		variant="outline"
		size="sm"
		class="w-full"
		value={el.sizing}
		onValueChange={(v) => v && editor.update({ sizing: v as TextSizing })}
	>
		<ToggleGroup.Item value="fixed" class="flex-1 text-xs">Fixed</ToggleGroup.Item>
		<ToggleGroup.Item value="shrink" class="flex-1 text-xs">Shrink</ToggleGroup.Item>
		<ToggleGroup.Item value="fill" class="flex-1 text-xs">Fill</ToggleGroup.Item>
	</ToggleGroup.Root>
	<p class="text-xs text-muted-foreground">
		{#if el.sizing === 'fill'}
			The box sets the size, growing as well as shrinking, and lines break only where you typed
			them. A field bound to a column sizes itself to what is on screen, so turn preview on to size
			it against real data.
		{:else if el.sizing === 'shrink'}
			Only ever comes down from the size above, and lines break only where you typed them, so a long
			value gets smaller rather than reflowing.
		{:else}
			Keeps the size above and wraps to fit the box, cutting off whatever still runs past it.
		{/if}
	</p>
</div>
