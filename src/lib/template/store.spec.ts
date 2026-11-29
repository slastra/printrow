import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { blankTemplate, type Template } from './schema';
import { getTemplate, putTemplate, toJson } from './library';
import { TemplateStore } from './store.svelte';
import { EditorState } from './editor.svelte';

// Bun has neither API. Both are installed for this file only, so no other spec
// runs against storage it did not ask for.
const memory = new Map<string, string>();
beforeAll(() => {
	Object.assign(globalThis, {
		indexedDB: new IDBFactory(),
		IDBKeyRange,
		localStorage: {
			getItem: (k: string) => memory.get(k) ?? null,
			setItem: (k: string, v: string) => void memory.set(k, String(v)),
			removeItem: (k: string) => void memory.delete(k),
			clear: () => memory.clear()
		}
	});
});

afterAll(() => {
	for (const key of ['indexedDB', 'IDBKeyRange', 'localStorage']) {
		delete (globalThis as Record<string, unknown>)[key];
	}
});

/** Long enough for the autosave timer, and the write it starts, to finish. */
const settle = () => Bun.sleep(500);
/** Let a write that was started without being awaited land. */
const land = () => Bun.sleep(20);

const named = (name: string): Template => ({ ...blankTemplate(), name });

describe('the autosave', () => {
	test('writes the template as it is when the save runs, not when it was scheduled', async () => {
		let t = named('first');
		const store = new TemplateStore(() => t);
		store.schedule();
		t = { ...t, name: 'second' };
		await settle();
		expect((await getTemplate(t.id))?.name).toBe('second');
	});

	test('flush writes a pending save at once', async () => {
		const t = named('flushed');
		const store = new TemplateStore(() => t);
		store.schedule();
		store.flush();
		await land();
		expect((await getTemplate(t.id))?.name).toBe('flushed');
	});

	test('a template just opened is not written back unchanged', async () => {
		const t = named('opened');
		const store = new TemplateStore(() => t);
		store.adopted(t);
		store.schedule();
		await settle();
		expect(await getTemplate(t.id)).toBeNull();
	});

	test('deleting the open template drops its pending save, so it stays deleted', async () => {
		const t = named('doomed');
		await putTemplate(t);
		const store = new TemplateStore(() => t);
		store.schedule();
		await store.remove(t.id);
		await settle();
		expect(await getTemplate(t.id)).toBeNull();
	});
});

describe('switching templates in the editor', () => {
	test('an edit made just before the switch is saved, not dropped', async () => {
		const ed = new EditorState();
		await ed.importFile(toJson(named('A')));
		const a = ed.template.id;
		ed.add('text');
		// inside the autosave delay: the edit is still only on the timer
		await ed.importFile(toJson(named('B')));
		await land();
		expect((await getTemplate(a))?.elements).toHaveLength(1);
	});

	test('the library lists a template once it is saved', async () => {
		const ed = new EditorState();
		await ed.importFile(toJson(named('listed')));
		expect(ed.library.some((e) => e.id === ed.template.id)).toBe(true);
	});
});
