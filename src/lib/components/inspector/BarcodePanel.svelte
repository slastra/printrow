<script lang="ts">
	import { editor } from '#lib/template/editor.svelte.js';
	import { BARCODE_TYPES, type BarcodeElement, type BarcodeType } from '#lib/template/schema.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as Select from '#lib/components/ui/select/index.js';

	let {
		el,
		/** The data field, so a canvas double-click can focus it. */
		field = $bindable(null)
	}: { el: BarcodeElement; field?: HTMLInputElement | null } = $props();
</script>

<div class="space-y-1.5">
	<Label>Symbology</Label>
	<Select.Root
		type="single"
		value={el.bcid}
		onValueChange={(v) => editor.update({ bcid: v as BarcodeType })}
	>
		<Select.Trigger class="w-full">{el.bcid}</Select.Trigger>
		<Select.Content>
			{#each BARCODE_TYPES as t (t)}
				<Select.Item value={t}>{t}</Select.Item>
			{/each}
		</Select.Content>
	</Select.Root>
</div>
<div class="space-y-1.5">
	<Label for="bc-data">Data</Label>
	<Input
		id="bc-data"
		bind:ref={field}
		value={el.data}
		placeholder={'{{code}}'}
		oninput={(e) => editor.update({ data: e.currentTarget.value })}
	/>
	<p class="text-xs text-muted-foreground">Supports {'{{var}}'} placeholders.</p>
</div>
