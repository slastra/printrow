import { TemplateSchema, type Template } from './schema';
import {
	deleteTemplate,
	getTemplate,
	hasLibrary,
	listTemplates,
	migrateLegacyAutosave,
	putTemplate,
	readCurrentId,
	writeCurrentId,
	type LibraryEntry
} from './library';

/** The single-slot autosave from before the library, and the fallback without IndexedDB. */
const STORAGE_KEY = 'printrow:template:v1';
/** How long after the last edit the autosave waits, so a burst of edits is one write. */
const SAVE_DELAY_MS = 400;

/**
 * Where templates live between sessions: the IndexedDB library, the pointer
 * to the one last open, and the autosave that keeps it written.
 *
 * The editor owns the template being edited and every change to it; this owns
 * getting it to storage and back. It reads the current template through the
 * getter it is given, at the moment a save actually runs, so a save always
 * writes what is on screen rather than what was there when it was scheduled.
 */
export class TemplateStore {
	/**
	 * Every saved template, newest first. Kept in state so the menu re-renders
	 * on a save or a delete without anyone having to remember to refresh it.
	 */
	library = $state<LibraryEntry[]>([]);

	/**
	 * True while the last save failed. The page shows it, so a browser that
	 * cannot store anything does not quietly lose the work.
	 */
	saveFailed = $state(false);

	private timer: ReturnType<typeof setTimeout> | undefined;
	/** What was last written, so an unchanged template is not written again. */
	private lastSavedJson: string | null = null;

	constructor(private readonly current: () => Template) {}

	/**
	 * What to open at startup.
	 *
	 * Three sources in priority order: the library entry the pointer names, the
	 * pre-library autosave (migrated in on first run of this build), and the
	 * most recently touched template. Null means start blank. Every failure
	 * falls through to the next rather than throwing: an unreadable save must
	 * not wedge the editor.
	 */
	async loadInitial(): Promise<Template | null> {
		if (!hasLibrary()) return this.readLegacy();
		try {
			const migrated = await migrateLegacyAutosave();
			const id = readCurrentId();
			const saved = id ? await getTemplate(id) : null;
			const open = saved ?? migrated ?? (await this.newest());
			await this.refresh();
			return open;
		} catch {
			// storage unavailable (private mode, disabled, blocked upgrade): the
			// editor still works, it just cannot remember anything
			return this.readLegacy();
		}
	}

	/** A saved template by id, or null when it is gone or no longer parses. */
	open(id: string): Promise<Template | null> {
		return getTemplate(id);
	}

	/** The most recently touched template, for a pointer that names nothing. */
	async newest(): Promise<Template | null> {
		const [newest] = await listTemplates();
		return newest ? await getTemplate(newest.id) : null;
	}

	/** Delete a saved template, with no pending save left to write it back. */
	async remove(id: string) {
		if (id === this.current().id) this.cancel();
		await deleteTemplate(id);
		await this.refresh();
	}

	async refresh() {
		if (!hasLibrary()) return;
		try {
			this.library = await listTemplates();
		} catch {
			this.library = [];
		}
	}

	/**
	 * Record `t` as the template now open and as already saved. Called when the
	 * editor switches to it, after flushing whatever the outgoing one still had
	 * pending, or the incoming template's json would make that look saved.
	 */
	adopted(t: Template) {
		this.lastSavedJson = JSON.stringify(t);
		writeCurrentId(t.id);
	}

	/** Save the current template once edits pause. */
	schedule() {
		clearTimeout(this.timer);
		this.timer = setTimeout(() => this.write(), SAVE_DELAY_MS);
	}

	/**
	 * Write a pending save now instead of when its timer fires. Called before
	 * switching templates and when the page is being hidden or closed.
	 */
	flush() {
		if (this.timer === undefined) return;
		clearTimeout(this.timer);
		this.write();
	}

	/** Drop a pending save without writing it. */
	cancel() {
		clearTimeout(this.timer);
		this.timer = undefined;
	}

	/** Write the current template out now and wait for it, rather than on the timer. */
	async saveNow() {
		this.cancel();
		if (!hasLibrary()) return;
		const t = this.current();
		const json = JSON.stringify(t);
		await putTemplate(structuredClone($state.snapshot(t)));
		this.lastSavedJson = json;
		this.saveFailed = false;
		await this.refresh();
	}

	private write() {
		this.timer = undefined;
		const t = this.current();
		const json = JSON.stringify(t);
		if (json === this.lastSavedJson) return;
		this.lastSavedJson = json;
		if (!hasLibrary()) {
			try {
				localStorage.setItem(STORAGE_KEY, json);
				this.saveFailed = false;
			} catch {
				// out of quota with no IndexedDB to fall back on
				this.lastSavedJson = null;
				this.saveFailed = true;
			}
			return;
		}
		writeCurrentId(t.id);
		// The snapshot is taken here rather than inside putTemplate: structured
		// cloning a $state proxy throws, and the await means the template could
		// be mutated again before the write reads it.
		const row = structuredClone($state.snapshot(t));
		void putTemplate(row).then(
			() => {
				this.saveFailed = false;
				return this.refresh();
			},
			() => {
				// a failed write must not look like a successful one, or the next
				// change would be skipped as "already saved"
				this.lastSavedJson = null;
				this.saveFailed = true;
			}
		);
	}

	/** The old single-slot autosave, for a browser with no IndexedDB at all. */
	private readLegacy(): Template | null {
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			if (!raw) return null;
			const parsed = TemplateSchema.safeParse(JSON.parse(raw));
			return parsed.success ? parsed.data : null;
		} catch {
			// unreadable autosave: start fresh rather than wedge the editor
			return null;
		}
	}
}
