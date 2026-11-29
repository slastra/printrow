<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { printer } from '#lib/printer/ble.svelte.js';
	import { cn } from '#lib/utils.js';
	import BluetoothIcon from '@lucide/svelte/icons/bluetooth';
	import PrinterIcon from '@lucide/svelte/icons/printer';
	import PrintDialog from './PrintDialog.svelte';

	let open = $state(false);
</script>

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
	{#if printer.connected}
		<!-- connection is a quiet aside on the action, not the action itself -->
		<span class={cn('size-1.5 rounded-full', printer.statusColor)}></span>
		<span class="sr-only">(printer {printer.statusText})</span>
	{/if}
</Button>

<PrintDialog bind:open />
