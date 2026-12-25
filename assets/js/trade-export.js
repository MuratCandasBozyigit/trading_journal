const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
    let crc = value;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
    return crc >>> 0;
});

function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
}

function concatBytes(chunks) {
    const result = new Uint8Array(chunks.reduce((size, chunk) => size + chunk.length, 0));
    let offset = 0;
    for (const chunk of chunks) {
        result.set(chunk, offset);
        offset += chunk.length;
    }
    return result;
}

function dosTimestamp(date) {
    return {
        time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
        day: ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
    };
}

export function createStoredZip(files) {
    if (files.length > 65_535) throw new RangeError("ZIP export has too many files.");
    const encoder = new TextEncoder();
    const stamp = dosTimestamp(new Date());
    const localParts = [];
    const centralParts = [];
    let localOffset = 0;

    for (const file of files) {
        const name = encoder.encode(file.name);
        const data = typeof file.data === "string" ? encoder.encode(file.data) : file.data;
        if (!(data instanceof Uint8Array) || data.byteLength > 0xffffffff || name.length > 0xffff) {
            throw new RangeError("ZIP export contains an unsupported file.");
        }
        const checksum = crc32(data);
        const localHeader = new Uint8Array(30 + name.length);
        const local = new DataView(localHeader.buffer);
        local.setUint32(0, 0x04034b50, true);
        local.setUint16(4, 20, true);
        local.setUint16(6, 0x0800, true);
        local.setUint16(8, 0, true);
        local.setUint16(10, stamp.time, true);
        local.setUint16(12, stamp.day, true);
        local.setUint32(14, checksum, true);
        local.setUint32(18, data.byteLength, true);
        local.setUint32(22, data.byteLength, true);
        local.setUint16(26, name.length, true);
        local.setUint16(28, 0, true);
        localHeader.set(name, 30);
        localParts.push(localHeader, data);

        const centralHeader = new Uint8Array(46 + name.length);
        const central = new DataView(centralHeader.buffer);
        central.setUint32(0, 0x02014b50, true);
        central.setUint16(4, 20, true);
        central.setUint16(6, 20, true);
        central.setUint16(8, 0x0800, true);
        central.setUint16(10, 0, true);
        central.setUint16(12, stamp.time, true);
        central.setUint16(14, stamp.day, true);
        central.setUint32(16, checksum, true);
        central.setUint32(20, data.byteLength, true);
        central.setUint32(24, data.byteLength, true);
        central.setUint16(28, name.length, true);
        central.setUint16(30, 0, true);
        central.setUint16(32, 0, true);
        central.setUint16(34, 0, true);
        central.setUint16(36, 0, true);
        central.setUint32(38, 0, true);
        central.setUint32(42, localOffset, true);
        centralHeader.set(name, 46);
        centralParts.push(centralHeader);
        localOffset += localHeader.length + data.byteLength;
    }

    const centralDirectory = concatBytes(centralParts);
    const directoryOffset = localOffset;
    const localFiles = concatBytes(localParts);
    const end = new Uint8Array(22);
    const endView = new DataView(end.buffer);
    endView.setUint32(0, 0x06054b50, true);
    endView.setUint16(4, 0, true);
    endView.setUint16(6, 0, true);
    endView.setUint16(8, files.length, true);
    endView.setUint16(10, files.length, true);
    endView.setUint32(12, centralDirectory.byteLength, true);
    endView.setUint32(16, directoryOffset, true);
    endView.setUint16(20, 0, true);
    return concatBytes([localFiles, centralDirectory, end]);
}
