<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { data } from '#lib/template/data.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { pickFile } from '#lib/utils.js';
	import UploadIcon from '@lucide/svelte/icons/upload';

	async function onImport() {
		const file = await pickFile('.csv,text/csv');
		if (!file) return;
		try {
			await data.loadFile(file);
			toast.success(
				`${data.rows.length} ${data.rows.length === 1 ? 'row' : 'rows'} from ${file.name}`
			);
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Could not parse the CSV');
		}
	}
</script>

<Button variant="outline" size="sm" class="w-full" onclick={onImport}>
	<UploadIcon />
	{data.loaded ? 'Replace CSV' : 'Import CSV'}
</Button>
