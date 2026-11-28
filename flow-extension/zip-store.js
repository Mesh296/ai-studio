// zip-store.js — builds a .zip Blob with no compression ("stored" entries).
// Images are already compressed, so storing them is as small as deflating and needs no library.
// ponytail: no ZIP64, so the archive must stay under 4 GB and 65,535 files.

const ZipStore = (() => {
    const CRC_TABLE = new Uint32Array(256).map((_, n) => {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        return c >>> 0;
    });
    const crc32 = (bytes) => {
        let c = 0xffffffff;
        for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
        return (c ^ 0xffffffff) >>> 0;
    };

    // files: [{ name: '1.webp', bytes: Uint8Array }] → Blob('application/zip')
    function makeZip(files) {
        const parts = [], central = [];
        let offset = 0;
        for (const { name, bytes } of files) {
            const nameBytes = new TextEncoder().encode(name);
            const crc = crc32(bytes);
            const local = new DataView(new ArrayBuffer(30));
            local.setUint32(0, 0x04034b50, true); // local file header
            local.setUint16(4, 20, true);         // version needed
            local.setUint16(6, 0x0800, true);     // UTF-8 names
            local.setUint32(14, crc, true);
            local.setUint32(18, bytes.length, true);
            local.setUint32(22, bytes.length, true);
            local.setUint16(26, nameBytes.length, true);
            parts.push(local, nameBytes, bytes);

            const dir = new DataView(new ArrayBuffer(46));
            dir.setUint32(0, 0x02014b50, true);   // central directory header
            dir.setUint16(4, 20, true);
            dir.setUint16(6, 20, true);
            dir.setUint16(8, 0x0800, true);
            dir.setUint32(16, crc, true);
            dir.setUint32(20, bytes.length, true);
            dir.setUint32(24, bytes.length, true);
            dir.setUint16(28, nameBytes.length, true);
            dir.setUint32(42, offset, true);
            central.push(dir, nameBytes);
            offset += 30 + nameBytes.length + bytes.length;
        }
        const dirSize = central.reduce((s, p) => s + p.byteLength, 0);
        const end = new DataView(new ArrayBuffer(22));
        end.setUint32(0, 0x06054b50, true);       // end of central directory
        end.setUint16(8, files.length, true);
        end.setUint16(10, files.length, true);
        end.setUint32(12, dirSize, true);
        end.setUint32(16, offset, true);
        return new Blob([...parts, ...central, end], { type: 'application/zip' });
    }

    return { makeZip, crc32 };
})();

// Self-check: `node extension/zip-store.js` writes a zip and has `unzip -t` verify it.
if (typeof module !== 'undefined' && require.main === module) {
    const fs = require('fs'), os = require('os'), path = require('path'), { execSync } = require('child_process');
    const enc = (s) => new TextEncoder().encode(s);
    console.assert(ZipStore.crc32(enc('123456789')) === 0xcbf43926, 'crc32 check value');
    const files = [{ name: '1.txt', bytes: enc('first') }, { name: '2.txt', bytes: enc('second ảnh') }];
    ZipStore.makeZip(files).arrayBuffer().then((buf) => {
        const out = path.join(os.tmpdir(), 'zip-store-check.zip');
        fs.writeFileSync(out, Buffer.from(buf));
        console.log(execSync(`unzip -t ${out}`).toString().trim());
        console.assert(execSync(`unzip -p ${out} 2.txt`).toString() === 'second ảnh', 'content round-trip');
        fs.unlinkSync(out);
    });
}
