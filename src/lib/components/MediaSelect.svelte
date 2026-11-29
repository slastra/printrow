<script lang="ts">
	import { editor } from '#lib/template/editor.svelte.js';
	import {
		DOTS_PER_MM,
		MEDIA_PRESETS,
		MEDIA_MIN_MM,
		MEDIA_MAX_H_MM,
		MEDIA_MAX_W_MM
	} from '#lib/template/schema.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { clamp } from '#lib/utils.js';
	import RulerIcon from '@lucide/svelte/icons/ruler';

	// The design is not tied to a printer here: any size the schema allows can
	// be set, and whether it fits the printer is checked in the Print dialog,
	// where the printer is picked.
	const maxWmm = MEDIA_MAX_W_MM;
	const maxHmm = MEDIA_MAX_H_MM;

	const current = $derived(
		`${editor.template.width / DOTS_PER_MM}×${editor.template.height / DOTS_PER_MM}`
	);
	const isPreset = $derived(MEDIA_PRESETS.some((p) => `${p.wMm}×${p.hMm}` === current));
	const currentLabel = $derived(
		editor.isRound
			? `\u2300 ${editor.diameterMm} mm round`
			: (MEDIA_PRESETS.find((p) => `${p.wMm}×${p.hMm}` === current)?.label ??
					`${current.replace('×', ' × ')} mm`)
	);
	// Round stock has one dimension, not two: offering width and height would
	// let the dialog produce an ellipse, which no die cuts.
	const round = $derived(editor.isRound);

	/**
	 * What the select shows as picked. Held here and bound, rather than passed
	 * one way, so it can be put back to nothing after Custom… is picked:
	 * bits-ui ignores a pick of the item that is already selected, so a
	 * select left on "custom" could never open the dialog again.
	 */
	let picked = $state('');
	$effect.pre(() => {
		picked = isPreset ? current : '';
	});

	let customOpen = $state(false);
	let wMm = $state(50);
	let hMm = $state(30);

	function onChange(value: string) {
		if (value === 'custom') {
			picked = isPreset ? current : '';
			wMm = editor.template.width / DOTS_PER_MM;
			hMm = editor.template.height / DOTS_PER_MM;
			customOpen = true;
			return;
		}
		const [w, h] = value.split('×').map(Number);
		if (w && h) editor.setMedia(w, h);
	}

	function applyCustom() {
		if (round) {
			editor.setDiameter(Number(wMm) || 0);
			customOpen = false;
			return;
		}
		editor.setMedia(
			clamp(Number(wMm) || 0, MEDIA_MIN_MM, maxWmm),
			clamp(Number(hMm) || 0, MEDIA_MIN_MM, maxHmm)
		);
		customOpen = false;
	}
</script>

<Select.Root type="single" bind:value={picked} onValueChange={onChange}>
	<Select.Trigger class="w-full">
		<RulerIcon class="size-4 text-muted-foreground" />
		{currentLabel}
	</Select.Trigger>
	<Select.Content>
		{#each MEDIA_PRESETS as p (p.label)}
			<Select.Item value={`${p.wMm}×${p.hMm}`} label={p.label} />
		{/each}
		<Select.Item value="custom">Custom…</Select.Item>
	</Select.Content>
</Select.Root>

<Dialog.Root bind:open={customOpen}>
	<Dialog.Content class="sm:max-w-sm">
		<Dialog.Header>
			<Dialog.Title>Custom media size</Dialog.Title>
			<Dialog.Description>
				{round ? 'Round label diameter' : 'Label stock dimensions'} in millimeters.
			</Dialog.Description>
		</Dialog.Header>
		<form
			class="space-y-4"
			onsubmit={(e) => {
				e.preventDefault();
				applyCustom();
			}}
		>
			{#if round}
				<div class="space-y-1.5">
					<Label for="media-d">Diameter (mm)</Label>
					<Input id="media-d" type="number" min={MEDIA_MIN_MM} max={maxWmm} bind:value={wMm} />
				</div>
			{:else}
				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1.5">
						<Label for="media-w">Width (mm)</Label>
						<Input id="media-w" type="number" min={MEDIA_MIN_MM} max={maxWmm} bind:value={wMm} />
					</div>
					<div class="space-y-1.5">
						<Label for="media-h">Height (mm)</Label>
						<Input id="media-h" type="number" min={MEDIA_MIN_MM} max={maxHmm} bind:value={hMm} />
					</div>
				</div>
			{/if}
			<p class="text-xs text-muted-foreground">
				Up to {maxWmm} mm {round ? 'across' : `wide and ${maxHmm} mm long`}. Whether it fits your
				printer is checked when you print.
			</p>
			<Dialog.Footer>
				<Button type="button" variant="outline" onclick={() => (customOpen = false)}>Cancel</Button>
				<Button type="submit">Apply</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
