// The modern ICNS container accepts PNG chunks for all normal and Retina sizes.
const fs = require('node:fs');
const path = require('node:path');
function chunk(tag, bytes) {
  const header = Buffer.alloc(8);
  header.write(tag);
  header.writeUInt32BE(8 + bytes.length, 4);
  return Buffer.concat([header, bytes]);
}
const sizes = {
  icp4: 16,
  icp5: 32,
  icp6: 64,
  ic07: 128,
  ic08: 256,
  ic09: 512,
  ic10: 1024,
  ic11: 32,
  ic12: 64,
  ic13: 256,
  ic14: 512,
};
const icons = Object.entries(sizes).map(([tag, pixels]) =>
  chunk(tag, fs.readFileSync(path.join(process.argv[2], pixels + '.png'))),
);
fs.writeFileSync(process.argv[3], chunk('icns', Buffer.concat(icons)));
