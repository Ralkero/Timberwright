/** Draws the application icon (PNG + ICO) with the bundled Chromium. Run only when the mark changes. */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="256" height="256"><rect width="32" height="32" rx="5" fill="#2f3b40"/><path d="M5 22 L16 8 L27 22" fill="none" stroke="#e08a2e" stroke-width="4"/><path d="M9 25h14" stroke="#e9e2d0" stroke-width="3"/></svg>`;
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 256, height: 256 } });
await page.setContent(`<body style="margin:0;background:transparent">${svg}</body>`);
const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: 256, height: 256 } });
await b.close();
mkdirSync('src-tauri/icons', { recursive: true });
writeFileSync('src-tauri/icons/icon.png', png);
// An .ico file may hold a PNG image directly: 6-byte header, one 16-byte directory entry, then the PNG.
const head = Buffer.alloc(22);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4);
head.writeUInt8(0, 6); head.writeUInt8(0, 7); head.writeUInt8(0, 8); head.writeUInt8(0, 9); // 0 = 256 px
head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
writeFileSync('src-tauri/icons/icon.ico', Buffer.concat([head, png]));
console.log('wrote src-tauri/icons/icon.png and icon.ico');
