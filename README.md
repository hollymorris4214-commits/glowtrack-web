# GlowTrack 2.0 · Bathroom Shelf

Open [GlowTrack](https://hollymorris4214-commits.github.io/glowtrack-web/) in Safari on your iPhone or in a desktop browser. You can also open index.html directly on Windows. For offline use from the home screen, visit the hosted site online first and use Safari's Share menu to add it to your Home Screen.

## First use

- Today opens at the current routine. Tap a bottle or its row. On busy days, choose essentials after marking them in the routine editor. The sample day only adds examples when requested.
- Shelf stores products, optional resized photos, barcodes, expiry and opening dates. One unit means one container. Use the running-low flag for a partly used bottle. Scan out a finished container. At zero, the product joins your shopping list. Scan in or select Bought one to restock.
- Plan accepts a pasted weekly plan and previews every routine before saving. Use Copy ChatGPT prompt to get the format. Match the brand and product name exactly to link an item. Same name, days and time updates an existing routine. Other plans continue until paused or deleted. Schedules repeat weekly.
- Journal keeps notes, quick check-ins and snapshots of completed steps. Copy last 7 days includes notes, routine history, active products and shopping items. Only paste it into a chat if you want to share those details.
- More manages the ingredient and category libraries, JSON backups, data recovery and reset.

## Storage and upgrades

Records and resized photos stay in this browser on this device. There is no account, server database, passphrase or automatic sync. The local Windows file, the hosted site and a home-screen app can have separate storage. Export a backup before changing browsers, removing a home-screen app, clearing storage or moving devices. Keep exports private and outside this repository.

The first launch reads existing GlowTrack data from the same storage area and saves a new v3 data record. Legacy keys are retained for recovery. Old ticks are reconstructed from the labels available at upgrade. Data already lost in v8 cannot be inferred. Restore backup accepts a complete export as a file or pasted JSON, with validation, counts and confirmation. A local recovery copy is made before a restore, reset or plan import. It is overwritten by the next such operation. It shares the same space limit as the live data. Keep some storage free, especially if using photos.

## Development

Static files, no build step. index.html loads shelf.css, records.js (validation, storage and domain rules), camera.js (scanner and manual entry), and glow.js (screens and user actions). Test with Node 22 or newer using `node --test tests/records.test.js`. Check the hosted build on a real iPhone for camera permissions and offline behaviour. The camera requires a secure context. When native scanning is unavailable the scanner loads the pinned ZXing library 0.21.3 from unpkg with an integrity check. Camera frames are processed in the browser. Manual entry is available offline.

Deploy the tested files together at the root of the GitHub Pages branch. Update CACHE in service-worker.js with every release. Keep private exports, test screenshots and personal data out of Git. DM Sans is bundled locally under the SIL Open Font License in OFL.txt.
