// Make a single, portable HTML document. Source files stay directly runnable.
const { readFileSync, writeFileSync } = require('node:fs');
const read = (path) => readFileSync(path, 'utf8');
const embed = (path, type) => 'data:' + type + ';base64,' + readFileSync(path).toString('base64');
const scripts = [];
const css = read('style.css').replace(
  'vendor/inter.woff2',
  embed('vendor/inter.woff2', 'font/woff2'),
);
const notices = ['vendor/mp4-muxer-LICENSE.txt', 'vendor/inter-LICENSE.txt'].map(read).join('\n');
const page = read('index.html')
  .replaceAll('"icon.svg"', '"' + embed('icon.svg', 'image/svg+xml') + '"')
  .replace('<link rel="stylesheet" href="style.css" />', () => '<style>' + css + '</style>')
  .replace(/<script src="([^"]+)" defer><\/script>/g, (_, path) => {
    const source = read(path);
    if (/<\/script/i.test(source)) throw Error('Inline script end tag found in ' + path);
    scripts.push('<script>\n' + source + '\n</script>');
    return '';
  })
  .replace('</body>', () => scripts.join('\n') + '\n<!--\n' + notices + '\n-->\n</body>');
if (/<(link|script|img) [^>]*(src|href)="(?!data:)/i.test(page))
  throw Error('A local dependency is missing');
writeFileSync('Fretcut.html', page);
if (process.argv[2] && process.argv[3]) {
  const song = JSON.stringify(JSON.parse(read(process.argv[2]))).replaceAll('<', '\\u003c');
  const demo = page.replace(
    '<body>',
    () => '<body><script id="openingProject" type="application/json">' + song + '</script>',
  );
  writeFileSync(process.argv[3], demo);
}
