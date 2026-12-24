/** The two editor pages load a program from another address. It must be the one we tested, letter for letter. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/**
 * The versions that were opened in a browser, with the hash of the file. To add one:
 *   curl -s https://unpkg.com/@sveltia/cms@<version>/dist/sveltia-cms.js | openssl dgst -sha384 -binary | openssl base64 -A
 */
const TESTED = { '5.18.0': 'z0qYY7OT7YR2PYOi7wJ57LCCtaz+EI4DOC6DsQjF6zERgvu0FV35YvwhO/t1SPk/' };

for (const page of ['admin', 'members']) {
  test(`/${page}/ loads one exact version of the editor, with its hash`, () => {
    const html = readFileSync(new URL(`../public/${page}/index.html`, import.meta.url), 'utf8');
    const tags = html.match(/<script[\s\S]*?<\/script>/g);
    assert.equal(tags.length, 1, 'no other program runs on this page');
    const version = /src="https:\/\/unpkg\.com\/@sveltia\/cms@(\d+\.\d+\.\d+)\/dist\/sveltia-cms\.js"/.exec(tags[0])?.[1];
    assert.ok(version, 'the address must name one exact version, such as 5.18.0');
    assert.ok(TESTED[version], `version ${version} is new here. Open both editors with it, then add its hash to TESTED in tests/editor.test.mjs and to the page. The comment above TESTED says how to compute it.`);
    assert.match(tags[0], new RegExp(`integrity="sha384-${TESTED[version].replace(/[+/]/g, '\\$&')}"`));
    // Without this the browser does not check a file from another address; it refuses it.
    assert.match(tags[0], /crossorigin="anonymous"/);
  });
}
