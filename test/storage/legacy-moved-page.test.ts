import 'fake-indexeddb/auto';
import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { Document } from '../../src/document';
import { importBackup, parseBackup } from '../../src/storage/backup';
import { initStorage, MemoryStorage } from '../../src/storage';

// site/legacy/index.html is what eo3.dev serves after the move to fanf.ink. It reads the
// app's storage directly, so check that what it sends is a backup the app accepts.
const page = fs.readFileSync('site/legacy/index.html', 'utf8');
const script = page.match(/<script>([\s\S]*?)<\/script>/)![1];

describe('eo3.dev moved page', () => {
    it('sends fanf.ink a backup of the works saved by the app', async () => {
        const storage = await initStorage();
        const doc = new Document();
        doc.setTitle('Saved on eo3.dev');
        await storage.saveDocument('doc-1', doc);
        storage.close();
        localStorage.setItem('eo3:group-library', '[]');

        document.body.innerHTML = page.slice(page.indexOf('<main>'), page.indexOf('</main>') + 7);
        const targetWin = { postMessage: vi.fn() };
        const open = vi.spyOn(window, 'open').mockReturnValue(targetWin as unknown as Window);
        new Function(script)();

        await vi.waitFor(() => expect(document.getElementById('migrate-card')!.hidden).toBe(false));
        expect(document.getElementById('summary')!.textContent).toContain('1 work');

        document.getElementById('move-btn')!.click();
        const opened = new URL(open.mock.calls[0][0] as string);
        expect(opened.origin).toBe('https://fanf.ink');
        expect(opened.searchParams.get('migrate')).toBe('eo3.dev');

        window.dispatchEvent(
            new MessageEvent('message', {
                origin: 'https://fanf.ink',
                source: targetWin as unknown as Window,
                data: { type: 'eo3-migrate-ready' },
            })
        );
        const [payload, targetOrigin] = targetWin.postMessage.mock.calls[0];
        expect(targetOrigin).toBe('https://fanf.ink');
        expect(payload.type).toBe('eo3-migrate-payload');

        const backup = parseBackup(payload.backup);
        expect(backup.works.map((work) => work.title)).toEqual(['Saved on eo3.dev']);
        const target = new MemoryStorage();
        expect(await importBackup(target, payload.backup)).toHaveLength(1);

        open.mockRestore();
    });
});
