<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { printer } from '#lib/printer/ble.svelte.js';
	import { cn } from '#lib/utils.js';
	import BluetoothIcon from '@lucide/svelte/icons/bluetooth';
	import PrinterIcon from '@lucide/svelte/icons/printer';
	import PrintDialog from './PrintDialog.svelte';

	let open = $state(false);
</script>

<div class="space-y-1.5">
	<!-- Says what clicking it will do: until a printer is connected, the dialog
	     it opens is for picking and connecting one. -->
	<Button class="w-full justify-center gap-2" onclick={() => (open = true)}>
		{#if printer.connected}
			<PrinterIcon />
			Print
		{:else}
			<BluetoothIcon />
			Connect printer
		{/if}
	</Button>
	<!-- The connection as a caption under the action rather than a mark on it.
	     The word carries the state, so a fault reads at a glance and is not
	     color alone. -->
	{#if printer.connected}
		<p class="flex items-center gap-1.5 px-1 text-xs text-muted-foreground" aria-live="polite">
			<span class={cn('size-1.5 shrink-0 rounded-full', printer.statusColor)}></span>
			<span class="min-w-0 truncate">
				<span class="text-foreground">{printer.deviceName}</span> · {printer.statusText}
			</span>
		</p>
	{/if}
</div>

<PrintDialog bind:open />
