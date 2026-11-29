<script lang="ts">
	import { onMount } from 'svelte';
	import { printer } from '#lib/printer/ble.svelte.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Separator } from '#lib/components/ui/separator/index.js';
	import CheckIcon from '@lucide/svelte/icons/check';
	import XIcon from '@lucide/svelte/icons/x';
	import InfoIcon from '@lucide/svelte/icons/info';
	import printerImage from '#lib/assets/printer.png';

	let open = $state(false);

	const SEEN_KEY = 'printrow:seen-about:v1';

	// A first-time visitor's most useful fact is whether printing can work in
	// this browser at all, which is worth knowing before designing a label
	// rather than after. Marked seen on open, not on close, so refreshing
	// midway through reading it does not make it reappear.
	onMount(() => {
		try {
			if (localStorage.getItem(SEEN_KEY)) return;
			localStorage.setItem(SEEN_KEY, '1');
			open = true;
		} catch {
			// storage blocked: staying quiet beats greeting them on every load
		}
	});

	// Read live rather than at module load: the checks depend on the browser and
	// the origin, so a static list would lie to whoever most needs the truth.
	const checks = $derived([
		{
			ok: printer.hasBluetooth,
			label: 'Web Bluetooth',
			fix: 'Chromium only (Chrome, Edge, Opera). On Linux also enable chrome://flags/#enable-web-bluetooth and relaunch.'
		},
		{
			ok: printer.isSecure,
			label: 'Secure context',
			fix: 'Bluetooth needs https or localhost. On a plain http origin the printer cannot be reached at all.'
		}
	]);

	const ready = $derived(checks.every((c) => c.ok));
</script>

<Button variant="ghost" size="sm" class="justify-start gap-2" onclick={() => (open = true)}>
	<InfoIcon class="size-4" />
	<span>About</span>
</Button>

<Dialog.Root bind:open>
	<!-- tall content plus a short viewport (a phone, or a zoomed desktop) would
	     otherwise push the footer off-screen with no way to reach it -->
	<Dialog.Content class="max-h-[85svh] overflow-y-auto sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>About printrow</Dialog.Title>
			<Dialog.Description>
				A label designer that prints against CSV data over Web Bluetooth. No drivers, no installs,
				no print server.
			</Dialog.Description>
		</Dialog.Header>

		<img
			src={printerImage}
			alt="A KNAON Y50P thermal printer presenting a printed label that reads PRINTROW above a barcode"
			class="mx-auto w-44 max-w-full"
		/>

		<div class="space-y-3">
			<div class="space-y-1">
				<h3 class="text-sm font-medium">Supported printers</h3>
				<ul class="space-y-1.5 text-xs text-muted-foreground">
					<li>
						<strong class="font-medium text-foreground">KNAON Y50P</strong>: verified at 50 × 30 mm.
						The same hardware is white-labeled under other names, so the badge on the case is not
						the giveaway. If the vendor app pairs over Bluetooth and it takes 50 mm stock, it is
						worth a try.
					</li>
					<li>
						<strong class="font-medium text-foreground">NIIMBOT B1</strong>: prints 48 mm across the
						head, not the 50 mm its stock is, so design to 48 mm or feed the label left edge first.
					</li>
					<li>
						<strong class="font-medium text-foreground">Labeer Y43BT</strong>: a 4 in shipping-label
						printer, verified on 4 × 6 and 2 × 1 in stock. Pick the <code>_LE</code> entry in the Bluetooth
						chooser. It reports no status, so the dot stays gray.
					</li>
					<li>
						<strong class="font-medium text-foreground">Core Innovations CTP800BD</strong>: a 4 in
						shipping-label printer, verified on 4 × 6 in stock. It reports no status, and a jam does
						not stop the run. On Linux, BlueZ has to be set to reach it over BLE; the README has the
						two steps.
					</li>
					<li>
						<strong class="font-medium text-foreground">POLONO PM220S</strong>: a battery 2 in
						printer with a 48 mm head, verified on POLONO's own 50 × 30 mm roll. It reports its
						status, so a fault stops the run. Generic rolls with no RFID tag print fine. On Linux it
						needs the same BlueZ steps as the CTP800BD.
					</li>
				</ul>
				<p class="text-xs text-muted-foreground">
					Pick the target printer in the Print dialog: it sets the printable width, which differs
					between models.
				</p>
				<p class="text-xs text-muted-foreground">
					The NIIMBOT protocol was reverse-engineered by
					<a
						href="https://github.com/MultiMote/niimbluelib"
						target="_blank"
						rel="noreferrer"
						class="underline-offset-4 hover:text-foreground hover:underline">MultiMote</a
					>, whose niimbluelib the B1 support here is ported from.
				</p>
			</div>

			<Separator />

			<div class="space-y-2">
				<h3 class="text-sm font-medium">This browser</h3>
				{#each checks as c (c.label)}
					<div class="flex gap-2">
						{#if c.ok}
							<CheckIcon class="mt-0.5 size-3.5 shrink-0 text-emerald-500" />
						{:else}
							<XIcon class="mt-0.5 size-3.5 shrink-0 text-red-500" />
						{/if}
						<div class="min-w-0 space-y-0.5">
							<p class="text-xs leading-tight font-medium">{c.label}</p>
							{#if !c.ok}
								<p class="text-xs leading-snug text-muted-foreground">{c.fix}</p>
							{/if}
						</div>
					</div>
				{/each}
				<p class="text-xs text-muted-foreground">
					{#if ready}
						Everything the printer needs is available here.
					{:else}
						Designing and exporting still work. Only printing is blocked.
					{/if}
				</p>
			</div>
		</div>

		<Dialog.Footer class="sm:justify-between">
			<a
				href="https://github.com/slastra/printrow"
				target="_blank"
				rel="noreferrer"
				class="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
			>
				Source and protocol notes on GitHub
			</a>
			<Button variant="outline" size="sm" onclick={() => (open = false)}>Close</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
