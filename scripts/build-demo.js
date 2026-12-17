// Builds a single self-contained HTML demo (no server needed): dist/equipgo-demo.html
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const PAGES = process.argv.includes('--pages');
const safe = s => s.replace(/<\/script/gi, '<\\/script');
let html = R('public/index.html')
  .replace('<meta name="theme-color"', '<meta name="claude:search" content="Interactive demo of EQUIPGO, an Arabic right-to-left platform for renting electric tools and equipment in Batna, Algeria. Visitors browse a catalog with daily prices and availability, book with delivery and an e-contract; admins manage bookings, delivery routes, GPS tracking, clients and partner marketing campaigns. Looks like a modern rental marketplace with a dark admin dashboard.">\n<meta name="theme-color"')
  .replace('<link rel="stylesheet" href="/styles.css">', () => '<style>\n' + R('public/styles.css') + '\n</style>')
  .replace('<script src="/shared/core.js"></script>', () => '<script>window.EQUIPGO_DEMO=true;' + (PAGES ? '' : 'window.EQUIPGO_HOSTED=true;') + '</script>\n<script>\n' + safe(R('shared/core.js')) + '\n</script>')
  .replace('<script src="/icons.js"></script>', () => '<script>\n' + safe(R('public/icons.js')) + '\n</script>')
  .replace('<script src="/i18n.js"></script>', () => '<script>\n' + safe(R('public/i18n.js')) + '\n</script>')
  .replace('<script src="/api.js"></script>', () => '<script>\n' + safe(R('public/api.js')) + '\n</script>')
  .replace('<script src="/app.js"></script>', () => '<script>\n' + safe(R('public/app.js')) + '\n</script>');
fs.mkdirSync(path.join(__dirname, '..', 'dist'), { recursive: true });
const out = PAGES ? 'equipgo-pages.html' : 'equipgo-demo.html';
fs.writeFileSync(path.join(__dirname, '..', 'dist', out), html);
console.log('✔ dist/' + out, (html.length / 1024).toFixed(0) + ' KB');
