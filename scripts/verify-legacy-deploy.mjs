/**
 * Verifies that the old domain serves the "moved" page (site/legacy) at / and sends
 * everything else to the same path on the new domain.
 */
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const legacy = (process.argv[2] || 'https://eo3.dev').replace(/\/$/, '');
const target = (process.argv[3] || 'https://fanf.ink').replace(/\/$/, '');
const expected = await readFile('site/legacy/index.html', 'utf8');

const get = (path, redirect = 'follow') =>
    fetch(legacy + path, {
        redirect,
        headers: { 'Cache-Control': 'no-cache' },
        signal: AbortSignal.timeout(30_000),
    });

for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt) await delay(15_000);
    try {
        const entry = await get('/');
        const body = await entry.text();
        if (!entry.ok || body !== expected) {
            console.log(
                `Legacy entry attempt ${attempt + 1}: HTTP ${entry.status}, not the moved page yet`
            );
            continue;
        }
        const about = await get('/about', 'manual');
        const location = about.headers.get('location');
        if (about.status !== 301 || location !== `${target}/about`) {
            throw new Error(
                `Expected ${legacy}/about to 301 to ${target}/about, got ${about.status} ${location}`
            );
        }
        console.log(`${legacy}/ serves the moved page and /about redirects to ${target}/about`);
        process.exit(0);
    } catch (error) {
        if (error instanceof Error && error.message.startsWith('Expected')) throw error;
        console.log(
            `Legacy entry attempt ${attempt + 1}: network error (${error?.cause?.code || error})`
        );
    }
}

throw new Error(
    `${legacy}/ still isn't serving site/legacy/index.html. Check the Cloudflare cache.`
);
