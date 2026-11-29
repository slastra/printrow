<script lang="ts">
	import { editor } from '#lib/template/editor.svelte.js';
	import type { Ink } from '#lib/template/schema.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import LabelPanel from './inspector/LabelPanel.svelte';
	import TextPanel from './inspector/TextPanel.svelte';
	import BarcodePanel from './inspector/BarcodePanel.svelte';
	import RectPanel from './inspector/RectPanel.svelte';
	import IconPanel from './inspector/IconPanel.svelte';
	import ImagePanel from './inspector/ImagePanel.svelte';

	/**
	 * The sidebar's properties panel: the label itself when it is selected, a
	 * note for a multi-selection, or the selected element's own panel plus the
	 * controls every element shares (ink, delete).
	 */

	const el = $derived(editor.single);

	let textField = $state<HTMLTextAreaElement | null>(null);
	let dataField = $state<HTMLInputElement | null>(null);
	let iconPickerOpen = $state(false);

	let seenEdit: { id: string } | null = null;

	/**
	 * Answer a canvas double-click by focusing the element's primary field.
	 *
	 * Re-runs rather than firing once: the sidebar may still be opening when
	 * the request arrives, so the field does not exist on the first pass. The
	 * request is only ticked off once there was actually a field to focus.
	 */
	$effect(() => {
		const req = editor.editRequest;
		if (!req || req === seenEdit || !el || el.id !== req.id) return;

		const grab = (node: HTMLTextAreaElement | HTMLInputElement | null) => {
			node?.focus();
			node?.select();
			return Boolean(node);
		};

		// image and rect have nothing to type into: revealing the panel was the
		// whole ask, so they are done the moment they arrive
		let handled = true;
		if (el.type === 'text') handled = grab(textField);
		else if (el.type === 'barcode') handled = grab(dataField);
		else if (el.type === 'icon') iconPickerOpen = true;

		if (handled) seenEdit = req;
	});
</script>

{#if editor.labelSelected}
	<LabelPanel />
{:else if editor.selectedIds.length > 1}
	<div class="space-y-3">
		<p class="text-sm text-muted-foreground">{editor.selectedIds.length} elements selected.</p>
		<p class="text-xs text-muted-foreground">
			Use the toolbar above the canvas to align, distribute, group, and reorder.
		</p>
		<Button variant="destructive" class="w-full" onclick={() => editor.remove()}>
			<Trash2Icon /> Delete elements
		</Button>
	</div>
{:else if el}
	<div class="space-y-4">
		{#if el.type === 'text'}
			<TextPanel {el} bind:field={textField} />
		{:else if el.type === 'barcode'}
			<BarcodePanel {el} bind:field={dataField} />
		{:else if el.type === 'rect'}
			<RectPanel {el} />
		{:else if el.type === 'icon'}
			<IconPanel {el} bind:pickerOpen={iconPickerOpen} />
		{:else if el.type === 'image'}
			<ImagePanel {el} />
		{/if}

		<div class="space-y-1.5">
			<Label>Ink</Label>
			<ToggleGroup.Root
				type="single"
				variant="outline"
				value={el.ink}
				onValueChange={(v) => v && editor.update({ ink: v as Ink })}
				class="w-full"
			>
				<!-- literal ink black, never a theme token: the swatch describes
				     what the head burns, which does not follow the UI theme.
				     Clear shows the loaded stock, because that is exactly what a
				     knockout reveals. -->
				<ToggleGroup.Item value="black" class="flex-1 gap-1.5 text-xs">
					<span class="size-3 rounded-full border border-border" style="background: #000"></span>
					Black
				</ToggleGroup.Item>
				<ToggleGroup.Item value="clear" class="flex-1 gap-1.5 text-xs">
					<span
						class="size-3 rounded-full border border-border"
						style="background: {editor.template.stockColor}"
					></span>
					Clear
				</ToggleGroup.Item>
			</ToggleGroup.Root>
			{#if el.ink === 'clear'}
				<p class="text-xs text-muted-foreground">
					Leaves the stock unburned, so keep it above a solid shape in the layer order. With nothing
					behind, it prints blank.
				</p>
			{/if}
		</div>

		<Button variant="destructive" class="w-full" onclick={() => editor.remove()}>
			<Trash2Icon /> Delete element
		</Button>
	</div>
{:else}
	<p class="text-sm text-muted-foreground">Select an element to edit its properties.</p>
{/if}
