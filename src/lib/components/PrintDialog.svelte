<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { editor } from '#lib/template/editor.svelte.js';
	import { data } from '#lib/template/data.svelte.js';
	import { printer } from '#lib/printer/ble.svelte.js';
	import { buildPrintCanvas } from '#lib/template/raster.js';
	import { MODELS, MODEL_LIST, stockWidthMm, type PrinterId } from '#lib/printer/models.js';
	import type { RfidInfo } from '@slastra/nblib';
	import { parseRowSpec, describeRows } from '#lib/template/rows.js';
	import type { Template } from '#lib/template/schema.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { Slider } from '#lib/components/ui/slider/index.js';
	import { clamp, cn } from '#lib/utils.js';
	import BluetoothIcon from '@lucide/svelte/icons/bluetooth';
	import BluetoothOffIcon from '@lucide/svelte/icons/bluetooth-off';
	import PrinterIcon from '@lucide/svelte/icons/printer';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import LayersIcon from '@lucide/svelte/icons/layers';
	import RadioIcon from '@lucide/svelte/icons/radio';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	let connecting = $state(false);
	const unknown = $derived(data.unknownVars);
	const model = $derived(MODELS[editor.template.printer]);
	const fit = $derived(editor.fit);
	const mismatched = $derived(printer.mismatched(editor.template.printer));
	/** Nothing may print while the label cannot be rasterized for this head. */
	const blocked = $derived(!fit.fits || mismatched);

	// Session settings, not template ones: density is a preference and label
	// type describes the roll currently loaded, both of which can differ from
	// one print run to the next. They reset to the model's defaults when the
	// target printer changes.
	let density = $state(3);
	let labelType = $state(1);
	$effect(() => {
		density = model.defaultDensity;
		labelType = model.defaultLabelType;
	});

	// The tag read is a diagnostic, not a setting: it changes nothing about the
	// job, it just reports what the printer says is loaded. Held here rather
	// than in printer state because nothing outside this dialog wants it.
	let rfid = $state<RfidInfo | null | undefined>(undefined);
	let reading = $state(false);
	$effect(() => {
		// a new connection is a new roll as far as anyone knows
		void printer.deviceName;
		rfid = undefined;
	});

	async function readTag() {
		reading = true;
		try {
			const info = await printer.readRfid();
			rfid = info;
			// the parse is reconstructed rather than specified, so the raw bytes go
			// to the console where they can be read back and checked
			console.log('[printrow] RFID', info ?? 'no tag');
			if (!info) toast.info('No tag on this roll');
		} catch (e) {
			rfid = undefined;
			toast.error(e instanceof Error ? e.message : 'Tag read failed');
		} finally {
			reading = false;
		}
	}

	async function connect() {
		if (!printer.supported) {
			toast.error('Web Bluetooth unavailable', {
				description:
					'On Linux enable chrome://flags/#enable-web-bluetooth and relaunch; needs localhost or https.'
			});
			return;
		}
		connecting = true;
		try {
			await printer.connect(editor.template.printer);
			toast.success(`Connected to ${printer.deviceName}`);
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Connection failed');
		} finally {
			connecting = false;
		}
	}

	/**
	 * Run a job. Each entry builds one label from a template snapshot taken
	 * when the job starts: labels are rendered one at a time while it runs,
	 * and an undo, an edit or another template opened mid-batch must not leak
	 * into the labels still to come.
	 */
	async function run(makeBuilds: (template: Template) => (() => Promise<HTMLCanvasElement>)[]) {
		const template = $state.snapshot(editor.template) as Template;
		const builds = makeBuilds(template);
		try {
			const done = await printer.printJob(builds, {
				density,
				labelType,
				direction: template.printDirection
			});
			if (done === builds.length) {
				toast.success(done === 1 ? 'Label printed' : `Printed ${done} labels`);
			} else {
				toast.info(`Canceled after ${done} of ${builds.length}`);
			}
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Print failed');
		}
	}

	const build = (template: Template, row: Record<string, string> | undefined) => () =>
		buildPrintCanvas(template, data.valuesFor(row));

	/** Print row N always uses the row's real values, whatever the preview toggle. */
	const printOne = () => run((t) => [build(t, data.previewRow)]);

	// --- copies ----------------------------------------------------------------
	//
	// Only offered without a CSV: with one loaded, "how many" is answered by the
	// rows, and a copies count on top would multiply a batch nobody asked for.

	const MAX_COPIES = 100;
	let copies = $state(1);
	const copyCount = $derived(clamp(Math.round(Number(copies) || 1), 1, MAX_COPIES));

	const printCopies = () => {
		// one render shared by every copy: the label has no row to vary by, so
		// rasterizing it per copy would spend the whole batch drawing the same
		// thing
		run((t) => {
			const once = build(t, undefined);
			let canvas: Promise<HTMLCanvasElement> | undefined;
			return Array.from({ length: copyCount }, () => () => (canvas ??= once()));
		});
	};

	const printBatch = () => run((t) => data.rows.map((row) => build(t, row)));

	// --- subset --------------------------------------------------------------

	let spec = $state('');
	const selection = $derived(parseRowSpec(spec, data.rows.length));
	const count = $derived(selection.indices.length);

	const printSubset = () => run((t) => selection.indices.map((i) => build(t, data.rows[i])));
</script>

{#snippet fitWarning()}
	<div class="space-y-2">
		<p class="flex items-start gap-1.5 text-xs text-destructive">
			<TriangleAlertIcon class="mt-px size-3.5 shrink-0" />
			<span>This label is {fit.reason}, so it cannot be printed as it is.</span>
		</p>
		<Button
			variant="outline"
			size="sm"
			class="w-full text-xs"
			onclick={() => editor.fitToPrinter()}
		>
			Resize to {stockWidthMm(model)} mm
		</Button>
	</div>
{/snippet}

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-sm">
		<Dialog.Header>
			<Dialog.Title>{printer.connected ? 'Print' : 'Connect printer'}</Dialog.Title>
			<Dialog.Description>
				{#if printer.connected}
					Connected over Bluetooth.
				{:else}
					Pick your printer, then connect over Bluetooth.
				{/if}
			</Dialog.Description>
		</Dialog.Header>

		{#if !printer.connected}
			<div class="space-y-3">
				<!-- The printer belongs to the label: it sets the head width the design
				     is checked against. It is picked here because this is where it
				     matters, right before connecting to the one on the desk. -->
				<div class="space-y-1.5">
					<Label for="print-printer">Printer</Label>
					<Select.Root
						type="single"
						value={editor.template.printer}
						onValueChange={(v) => editor.setPrinter(v as PrinterId)}
					>
						<Select.Trigger id="print-printer" class="w-full">
							<PrinterIcon class="size-4 text-muted-foreground" />
							<!-- the trigger never wraps, so a long model name has to be allowed
							     to shrink, or it pushes the chevron out of the box -->
							<span class="min-w-0 flex-1 truncate text-left">{model.name}</span>
						</Select.Trigger>
						<Select.Content>
							{#each MODEL_LIST as m (m.id)}
								<Select.Item value={m.id} label={m.name} />
							{/each}
						</Select.Content>
					</Select.Root>
					<p class="text-xs text-muted-foreground">{model.blurb}</p>
				</div>
				{#if !fit.fits}
					{@render fitWarning()}
				{/if}
				<Button class="w-full" disabled={connecting} onclick={connect}>
					<BluetoothIcon />
					{connecting ? 'Connecting…' : 'Connect printer'}
				</Button>
			</div>
		{:else}
			<div class="space-y-4">
				<div class="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2">
					<span class={cn('size-2 shrink-0 rounded-full', printer.statusColor)}></span>
					<span class="min-w-0 flex-1">
						<span class="block truncate font-mono text-xs">{printer.deviceName}</span>
						<span class="block text-xs text-muted-foreground">
							{printer.statusText}{#if printer.versions}
								<span class="tabular-nums">
									· FW {printer.versions.firmware} · HW {printer.versions.hardware}
								</span>
							{/if}
						</span>
					</span>
					<Button
						variant="ghost"
						size="icon"
						class="size-7 shrink-0 cursor-pointer"
						title="Refresh status"
						aria-label="Refresh status"
						disabled={printer.busy}
						onclick={() => printer.readStatus()}
					>
						<RefreshCwIcon class="size-3.5" />
					</Button>
				</div>

				{#if unknown.length}
					<p class="flex items-start gap-1.5 text-xs text-amber-600 dark:text-amber-500">
						<TriangleAlertIcon class="mt-px size-3.5 shrink-0" />
						<span>
							Bad variable {unknown.length > 1 ? 'names' : 'name'}: {unknown.join(', ')}
						</span>
					</p>
				{/if}

				{#if printer.untagged}
					<p class="flex items-start gap-1.5 text-xs text-amber-600 dark:text-amber-500">
						<TriangleAlertIcon class="mt-px size-3.5 shrink-0" />
						<span>
							No tag read on this roll. The printer burns untagged stock at near-zero density, so
							labels will come out blank.
						</span>
					</p>
				{/if}

				{#if !fit.fits}
					{@render fitWarning()}
				{/if}

				{#if mismatched}
					<p class="flex items-start gap-1.5 text-xs text-destructive">
						<TriangleAlertIcon class="mt-px size-3.5 shrink-0" />
						<span>
							Connected to a {MODELS[printer.connectedTo ?? 'y50p'].name}, but this label is
							designed for a {model.name}.
						</span>
					</p>
					<Button
						variant="outline"
						size="sm"
						class="w-full text-xs"
						onclick={() => printer.connectedTo && editor.setPrinter(printer.connectedTo)}
					>
						Use the {MODELS[printer.connectedTo ?? 'y50p'].name} for this label
					</Button>
				{/if}

				{#if model.features.density || model.features.labelType}
					<div class="grid grid-cols-2 gap-3">
						{#if model.features.density}
							<div class="space-y-1.5">
								<div class="flex items-center justify-between">
									<Label class="text-xs text-muted-foreground">Density</Label>
									<span class="text-xs text-muted-foreground tabular-nums">{density}</span>
								</div>
								<!-- the slider has no room for its own value, so the label row
								     carries it, the way the inspector's sliders do -->
								<div class="flex h-8 items-center">
									<Slider
										label="Density"
										type="single"
										value={density}
										onValueChange={(v) => (density = v)}
										min={model.densityRange[0]}
										max={model.densityRange[1]}
										step={1}
									/>
								</div>
							</div>
						{/if}
						{#if model.features.labelType}
							<div class="space-y-1.5">
								<Label class="text-xs text-muted-foreground">Stock</Label>
								<Select.Root
									type="single"
									value={String(labelType)}
									onValueChange={(v) => (labelType = Number(v))}
								>
									<Select.Trigger class="h-8 w-full text-xs">
										{model.labelTypes.find((t) => t.value === labelType)?.label ?? 'Gap'}
									</Select.Trigger>
									<Select.Content>
										{#each model.labelTypes as t (t.value)}
											<Select.Item value={String(t.value)} label={t.label} />
										{/each}
									</Select.Content>
								</Select.Root>
							</div>
						{/if}
					</div>
				{/if}

				{#if printer.canReadRfid}
					<div class="space-y-1.5">
						<Button
							variant="outline"
							size="sm"
							class="h-8 w-full text-xs"
							disabled={reading || printer.busy}
							onclick={readTag}
						>
							<RadioIcon class="size-3.5" />
							{reading ? 'Reading…' : 'Read roll tag'}
						</Button>
						{#if rfid}
							<dl
								class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 rounded-md bg-muted/50 p-2 text-xs"
							>
								{#each [['Barcode', rfid.barcode], ['Serial', rfid.serial], ['Labels', rfid.total === undefined ? undefined : `${rfid.used ?? 0} of ${rfid.total} used`], ['UUID', rfid.uuid]] as [k, v] (k)}
									{#if v}
										<dt class="text-muted-foreground">{k}</dt>
										<dd class="truncate font-mono">{v}</dd>
									{/if}
								{/each}
								<dt class="text-muted-foreground">Raw</dt>
								<dd class="font-mono break-all text-muted-foreground">{rfid.raw}</dd>
							</dl>
						{/if}
					</div>
				{/if}

				{#if printer.progress}
					<div class="space-y-2">
						<div class="flex items-center justify-between text-sm">
							<span>Printing…</span>
							<span class="text-muted-foreground tabular-nums">
								{printer.progress.done}/{printer.progress.total}
							</span>
						</div>
						<div
							class="h-1.5 overflow-hidden rounded-full bg-muted"
							role="progressbar"
							aria-label="Print progress"
							aria-valuemin={0}
							aria-valuemax={printer.progress.total}
							aria-valuenow={printer.progress.done}
						>
							<div
								class="h-full rounded-full bg-primary transition-[width] duration-200"
								style="width: {(printer.progress.done / printer.progress.total) * 100}%"
							></div>
						</div>
						<Button variant="outline" size="sm" class="w-full" onclick={() => printer.cancel()}>
							Cancel
						</Button>
					</div>
				{:else}
					<div class="space-y-2">
						{#if data.loaded}
							<Button class="w-full" disabled={printer.busy || blocked} onclick={printOne}>
								<PrinterIcon />
								Print row {data.previewIndex + 1}
							</Button>
							<Button
								variant="secondary"
								class="w-full"
								disabled={printer.busy || blocked}
								onclick={printBatch}
							>
								<LayersIcon />
								Print {data.rows.length === 1 ? 'the 1 label' : `all ${data.rows.length} labels`}
							</Button>

							<div class="space-y-1.5 pt-1">
								<Label for="row-spec" class="text-xs text-muted-foreground">Or a subset</Label>
								<div class="flex gap-2">
									<Input
										id="row-spec"
										bind:value={spec}
										placeholder="1-5, 8, 12-20"
										autocomplete="off"
										spellcheck={false}
										aria-invalid={Boolean(selection.error)}
										class="font-mono text-xs"
										onkeydown={(e) => {
											if (e.key === 'Enter' && count && !printer.busy && !blocked) printSubset();
										}}
									/>
									<Button
										variant="outline"
										class="shrink-0"
										disabled={printer.busy || blocked || !count}
										onclick={printSubset}
									>
										<PrinterIcon />
										Print{count ? ` ${count}` : ''}
									</Button>
								</div>
								<p class="text-xs {selection.error ? 'text-destructive' : 'text-muted-foreground'}">
									{#if selection.error}
										{selection.error}
									{:else if count}
										{count === 1 ? 'Row' : 'Rows'}
										{describeRows(selection.indices)}, in that order.
									{:else}
										Type row numbers to print only those, in document order.
									{/if}
								</p>
							</div>
						{:else}
							<div class="flex gap-2">
								<Input
									type="number"
									min={1}
									max={MAX_COPIES}
									step={1}
									bind:value={copies}
									aria-label="Copies"
									class="w-20 text-xs tabular-nums"
									onkeydown={(e) => {
										if (e.key === 'Enter' && !printer.busy && !blocked) printCopies();
									}}
								/>
								<Button class="flex-1" disabled={printer.busy || blocked} onclick={printCopies}>
									<PrinterIcon />
									Print {copyCount === 1 ? 'label' : `${copyCount} labels`}
								</Button>
							</div>
						{/if}
					</div>
				{/if}
			</div>
		{/if}

		{#if printer.connected}
			<Dialog.Footer class="sm:justify-start">
				<Button
					variant="ghost"
					size="sm"
					class="text-muted-foreground"
					disabled={printer.busy}
					onclick={() => printer.disconnect()}
				>
					<BluetoothOffIcon /> Disconnect
				</Button>
			</Dialog.Footer>
		{/if}
	</Dialog.Content>
</Dialog.Root>
