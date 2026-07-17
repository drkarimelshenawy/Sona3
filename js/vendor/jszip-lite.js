/* Minimal local JSZip-compatible STORE writer for Sona3 image archives.
   Supports the subset used by reports.js: new JSZip().file(name, Blob).generateAsync({type:"blob"}). */
(function(){
  "use strict";
  if(window.JSZip) return;

  const encoder = new TextEncoder();
  const crcTable = new Uint32Array(256);
  for(let n = 0; n < 256; n++){
    let c = n;
    for(let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }

  function crc32(bytes){
    let c = 0xffffffff;
    for(let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function u16(value){
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, value, true);
    return b;
  }
  function u32(value){
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, value >>> 0, true);
    return b;
  }
  function concat(parts, type){
    return new Blob(parts, { type: type || "application/zip" });
  }
  async function toBytes(value){
    if(value instanceof Uint8Array) return value;
    if(value instanceof ArrayBuffer) return new Uint8Array(value);
    if(value instanceof Blob) return new Uint8Array(await value.arrayBuffer());
    return encoder.encode(String(value == null ? "" : value));
  }
  function dosDateTime(date){
    const d = date || new Date();
    const time = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((Math.floor(d.getSeconds() / 2)) & 31);
    const day = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    return { time: time, date: day };
  }

  function JSZipLite(){
    this.files = {};
    this._entries = [];
  }
  JSZipLite.prototype.file = function(name, data){
    const entry = { name: String(name || "file"), data: data };
    this.files[entry.name] = entry;
    this._entries.push(entry);
    return this;
  };
  JSZipLite.prototype.generateAsync = async function(options){
    options = options || {};
    const fileParts = [];
    const centralParts = [];
    let offset = 0;
    for(const entry of this._entries){
      const nameBytes = encoder.encode(entry.name.replace(/^\/+/, ""));
      const dataBytes = await toBytes(entry.data);
      const crc = crc32(dataBytes);
      const stamp = dosDateTime(new Date());
      const localHeader = [
        u32(0x04034b50), u16(20), u16(0), u16(0), u16(stamp.time), u16(stamp.date),
        u32(crc), u32(dataBytes.length), u32(dataBytes.length), u16(nameBytes.length), u16(0),
        nameBytes
      ];
      fileParts.push.apply(fileParts, localHeader.concat([dataBytes]));
      const localSize = localHeader.reduce((sum, part) => sum + part.length, 0) + dataBytes.length;
      centralParts.push(
        u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(stamp.time), u16(stamp.date),
        u32(crc), u32(dataBytes.length), u32(dataBytes.length), u16(nameBytes.length), u16(0),
        u16(0), u16(0), u16(0), u32(0), u32(offset), nameBytes
      );
      offset += localSize;
    }
    const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
    const end = [
      u32(0x06054b50), u16(0), u16(0), u16(this._entries.length), u16(this._entries.length),
      u32(centralSize), u32(offset), u16(0)
    ];
    const blob = concat(fileParts.concat(centralParts, end));
    if(options.type === "arraybuffer") return blob.arrayBuffer();
    return blob;
  };

  window.JSZip = JSZipLite;
})();
