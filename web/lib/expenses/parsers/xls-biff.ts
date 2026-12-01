const FREE = 0xfffffffe;
const END = 0xfffffffe;

function readCfbStream(buf: Uint8Array, names: string[]): Uint8Array | null {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const sig = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  if (buf.length < 512 || sig.some((b, i) => buf[i] !== b)) return null;
  const sectorSize = 1 << dv.getUint16(0x1e, true);
  const miniSize = 1 << dv.getUint16(0x20, true);
  const firstDir = dv.getUint32(0x30, true);
  const miniCutoff = dv.getUint32(0x38, true);
  const firstMiniFat = dv.getUint32(0x3c, true);
  let difatSector = dv.getUint32(0x44, true);
  const offset = (s: number) => (s + 1) * sectorSize;

  const fatSectors: number[] = [];
  for (let i = 0; i < 109; i++) {
    const s = dv.getUint32(0x4c + i * 4, true);
    if (s < FREE) fatSectors.push(s);
  }
  for (let guard = 0; difatSector < FREE && guard < 10000; guard++) {
    const base = offset(difatSector);
    const per = sectorSize / 4 - 1;
    for (let i = 0; i < per; i++) {
      const s = dv.getUint32(base + i * 4, true);
      if (s < FREE) fatSectors.push(s);
    }
    difatSector = dv.getUint32(base + per * 4, true);
  }
  const fat: number[] = [];
  for (const s of fatSectors) {
    const base = offset(s);
    for (let i = 0; i < sectorSize / 4 && base + i * 4 + 4 <= buf.length; i++) fat.push(dv.getUint32(base + i * 4, true));
  }
  const chain = (start: number, table: number[]) => {
    const out: number[] = [];
    for (let s = start; s < END && out.length <= table.length; s = table[s] ?? END) out.push(s);
    return out;
  };
  const readChain = (start: number, size: number) => {
    const out = new Uint8Array(size);
    let pos = 0;
    for (const s of chain(start, fat)) {
      if (pos >= size) break;
      const n = Math.min(sectorSize, size - pos);
      out.set(buf.subarray(offset(s), offset(s) + n), pos);
      pos += n;
    }
    return out.subarray(0, pos);
  };

  const dirSectors = chain(firstDir, fat);
  const dir = readChain(firstDir, dirSectors.length * sectorSize);
  const ddv = new DataView(dir.buffer, dir.byteOffset, dir.byteLength);
  type Entry = { name: string; type: number; start: number; size: number };
  const entries: Entry[] = [];
  for (let o = 0; o + 128 <= dir.length; o += 128) {
    const nameLen = ddv.getUint16(o + 0x40, true);
    let name = "";
    for (let i = 0; i + 2 < nameLen; i += 2) name += String.fromCharCode(ddv.getUint16(o + i, true));
    entries.push({ name, type: dir[o + 0x42], start: ddv.getUint32(o + 0x74, true), size: ddv.getUint32(o + 0x78, true) });
  }
  const root = entries.find((e) => e.type === 5);
  const target = entries.find((e) => e.type === 2 && names.includes(e.name));
  if (!target) return null;
  if (target.size >= miniCutoff || !root) return readChain(target.start, target.size);

  const miniStream = readChain(root.start, root.size);
  const miniFatRaw = readChain(firstMiniFat, chain(firstMiniFat, fat).length * sectorSize);
  const mdv = new DataView(miniFatRaw.buffer, miniFatRaw.byteOffset, miniFatRaw.byteLength);
  const miniFat: number[] = [];
  for (let i = 0; i + 4 <= miniFatRaw.length; i += 4) miniFat.push(mdv.getUint32(i, true));
  const out = new Uint8Array(target.size);
  let pos = 0;
  for (const s of chain(target.start, miniFat)) {
    if (pos >= target.size) break;
    const n = Math.min(miniSize, target.size - pos);
    out.set(miniStream.subarray(s * miniSize, s * miniSize + n), pos);
    pos += n;
  }
  return out.subarray(0, pos);
}

type Rec = { type: number; data: Uint8Array };

function records(stream: Uint8Array): Rec[] {
  const out: Rec[] = [];
  const dv = new DataView(stream.buffer, stream.byteOffset, stream.byteLength);
  for (let o = 0; o + 4 <= stream.length; ) {
    const type = dv.getUint16(o, true);
    const len = dv.getUint16(o + 2, true);
    out.push({ type, data: stream.subarray(o + 4, o + 4 + len) });
    o += 4 + len;
  }
  return out;
}

class Reader {
  private i = 0;
  private o = 0;
  constructor(private readonly parts: Uint8Array[]) {}
  private get cur() {
    return this.parts[this.i];
  }
  private ensure() {
    while (this.i < this.parts.length && this.o >= this.cur.length) {
      this.i++;
      this.o = 0;
    }
  }
  atBoundary() {
    return this.o >= (this.cur?.length ?? 0);
  }
  u8() {
    this.ensure();
    return this.cur ? this.cur[this.o++] : 0;
  }
  u16() {
    return this.u8() | (this.u8() << 8);
  }
  u32() {
    return (this.u16() | (this.u16() << 16)) >>> 0;
  }
  skip(n: number) {
    for (let k = 0; k < n; k++) this.u8();
  }
  chars(cch: number, high: boolean): string {
    let s = "";
    let wide = high;
    for (let k = 0; k < cch; k++) {
      if (this.atBoundary() && this.i + 1 < this.parts.length) {
        this.i++;
        this.o = 0;
        wide = (this.u8() & 1) === 1;
      }
      s += String.fromCharCode(wide ? this.u16() : this.u8());
    }
    return s;
  }
  unicodeString(): string {
    const cch = this.u16();
    const flags = this.u8();
    const runs = flags & 0x08 ? this.u16() : 0;
    const ext = flags & 0x04 ? this.u32() : 0;
    const s = this.chars(cch, (flags & 1) === 1);
    this.skip(runs * 4 + ext);
    return s;
  }
}

function rkValue(rk: number): number {
  let v: number;
  if (rk & 2) {
    v = rk >> 2;
  } else {
    const b = new DataView(new ArrayBuffer(8));
    b.setUint32(4, rk & 0xfffffffc, true);
    v = b.getFloat64(0, true);
  }
  return rk & 1 ? v / 100 : v;
}

const BUILTIN_DATE = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);

function serialToIso(serial: number): string {
  const ms = Math.round((serial - 25569) * 86400000);
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Legacy Excel 97–2003 (.xls, BIFF8 in an OLE compound file): returns the
 * first worksheet as a string matrix. Numbers formatted as dates come back
 * as YYYY-MM-DD.
 */
export function readXlsFirstSheet(bytes: Uint8Array): string[][] | null {
  const stream = readCfbStream(bytes, ["Workbook", "Book"]);
  if (!stream) return null;
  const recs = records(stream);
  const sst: string[] = [];
  const formats = new Map<number, string>();
  const xfFormat: number[] = [];
  const cells = new Map<number, Map<number, string>>();
  let bofCount = 0;
  let inSheet = false;
  let pendingFormula: [number, number] | null = null;

  const put = (row: number, col: number, value: string) => {
    if (!cells.has(row)) cells.set(row, new Map());
    cells.get(row)!.set(col, value);
  };
  const isDateXf = (xf: number) => {
    const f = xfFormat[xf];
    if (f === undefined) return false;
    if (BUILTIN_DATE.has(f)) return true;
    const code = (formats.get(f) ?? "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, "");
    return /[dy]/i.test(code) || /m{1,4}/i.test(code.replace(/[^dmy]/gi, "")) && /[dy]/i.test(code);
  };
  const num = (row: number, col: number, xf: number, v: number) =>
    put(row, col, isDateXf(xf) ? serialToIso(v) : String(v));

  for (let r = 0; r < recs.length; r++) {
    const { type, data } = recs[r];
    const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
    if (type === 0x0809) {
      bofCount++;
      inSheet = bofCount === 2;
      continue;
    }
    if (type === 0x000a && inSheet) break;
    if (type === 0x041e) {
      const ifmt = dv.getUint16(0, true);
      formats.set(ifmt, new Reader([data.subarray(2)]).unicodeString());
    } else if (type === 0x00e0) {
      xfFormat.push(dv.getUint16(2, true));
    } else if (type === 0x00fc) {
      const parts = [data];
      while (recs[r + 1]?.type === 0x003c) parts.push(recs[++r].data);
      const rd = new Reader(parts);
      rd.u32();
      const unique = rd.u32();
      for (let k = 0; k < unique; k++) sst.push(rd.unicodeString());
    } else if (!inSheet) {
      continue;
    } else if (type === 0x00fd) {
      put(dv.getUint16(0, true), dv.getUint16(2, true), sst[dv.getUint32(6, true)] ?? "");
    } else if (type === 0x0204) {
      put(dv.getUint16(0, true), dv.getUint16(2, true), new Reader([data.subarray(6)]).unicodeString());
    } else if (type === 0x0203) {
      num(dv.getUint16(0, true), dv.getUint16(2, true), dv.getUint16(4, true), dv.getFloat64(6, true));
    } else if (type === 0x027e) {
      num(dv.getUint16(0, true), dv.getUint16(2, true), dv.getUint16(4, true), rkValue(dv.getUint32(6, true)));
    } else if (type === 0x00bd) {
      const row = dv.getUint16(0, true);
      const first = dv.getUint16(2, true);
      const n = (data.length - 6) / 6;
      for (let k = 0; k < n; k++) {
        num(row, first + k, dv.getUint16(4 + k * 6, true), rkValue(dv.getUint32(6 + k * 6, true)));
      }
    } else if (type === 0x0006) {
      const row = dv.getUint16(0, true);
      const col = dv.getUint16(2, true);
      if (dv.getUint16(12, true) === 0xffff) {
        pendingFormula = data[6] === 0 ? [row, col] : null;
      } else {
        num(row, col, dv.getUint16(4, true), dv.getFloat64(6, true));
      }
    } else if (type === 0x0207 && pendingFormula) {
      put(pendingFormula[0], pendingFormula[1], new Reader([data]).unicodeString());
      pendingFormula = null;
    }
  }

  const rowIdx = [...cells.keys()].sort((a, b) => a - b);
  return rowIdx.map((ri) => {
    const row = cells.get(ri)!;
    const width = Math.max(...row.keys()) + 1;
    return Array.from({ length: width }, (_, c) => row.get(c) ?? "");
  });
}
