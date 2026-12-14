const fs = require('fs'),
  sharp = require('sharp');
(async () => {
  const ico = (await import('png-to-ico')).default;
  const icon = await sharp(
    Buffer.from(
      '<svg width="256" height="256" viewBox="0 0 72 72" xmlns="http://www.w3.org/2000/svg"><rect width="72" height="72" rx="17" fill="#ffffff"/><g transform="translate(4 4)">' +
        fs.readFileSync('logo.svg', 'utf8').split('>\n').slice(1).join('>\n').replace('</svg>', '') +
        '</g></svg>',
    ),
  )
    .png()
    .toBuffer();
  fs.writeFileSync('logo.ico', await ico([icon]));
  await sharp('night.png').webp({ quality: 91 }).toFile('night.webp');
  await sharp('island.png').webp({ quality: 92 }).toFile('island.webp');
  for (let i = 0; i < 6; i++) {
    let x = (i % 3) * 512,
      y = i >= 3 ? 512 : 0;
    await sharp('stamps.png')
      .extract({ left: [24, 523, 1024][i % 3], top: i < 3 ? 11 : 518, width: 490, height: 490 })
      .webp({ quality: 91 })
      .toFile('asset' + (i + 6) + '.webp');
    await sharp('sprites.png')
      .extract({ left: x - (i === 4 ? 10 : 0), top: y, width: 512, height: 512 })
      .resize(256)
      .webp({ quality: 93 })
      .toFile('asset' + i + '.webp');
  }
  for (let i = 0; i < 6; i++)
    await sharp('sprites2.png')
      .extract({ left: 512 * (i % 3), top: Math.floor(i / 3) * 512, width: 512, height: 512 })
      .resize(256)
      .webp({ quality: 93 })
      .toFile('asset' + (12 + i) + '.webp');
  for (let i = 0; i < 9; i++)
    await sharp('covers.png')
      .extract({ left: 512 * (i % 3) + 5, top: [4, 344, 685][Math.floor(i / 3)], width: 502, height: 330 })
      .webp({ quality: 89 })
      .toFile('asset' + (18 + i) + '.webp');
  for (let i = 0; i < 16; i++)
    await sharp('covers-extra.png')
      .extract({ left: 384 * (i % 4) + 4, top: 256 * Math.floor(i / 4) + 4, width: 376, height: 248 })
      .webp({ quality: 90 })
      .toFile('asset' + (27 + i) + '.webp');
  for (let i = 0; i < 16; i++)
    await sharp('broadcast-covers.png')
      .extract({ left: 384 * (i % 4) + 4, top: Math.floor(i / 4) * 256 + 4, width: 376, height: 248 })
      .webp({ quality: 90 })
      .toFile('asset' + (43 + i) + '.webp');
  for (let i = 0; i < 16; i++)
    await sharp('listening-covers.png')
      .extract({ left: 384 * (i % 4) + 4, top: Math.floor(i / 4) * 256 + 4, width: 376, height: 248 })
      .webp({ quality: 90 })
      .toFile('asset' + (59 + i) + '.webp');
  console.log('Ready');
})();
