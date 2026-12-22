#!/usr/bin/env python3
"""List the Windows resources embedded in a PE .exe (icons + VERSIONINFO).

Usage: python3 tools/inspect_pe_resources.py dist_win/ZG_SC_Telemetry_v4.0.4.exe
Pure standard library - no extra packages needed.
"""
import struct
import sys

TYPES = {3: "RT_ICON", 14: "RT_GROUP_ICON", 16: "RT_VERSION", 24: "RT_MANIFEST"}


def main(path):
    d = open(path, "rb").read()
    pe = struct.unpack_from("<I", d, 0x3C)[0]
    assert d[pe:pe + 4] == b"PE\0\0", "not a PE file"
    nsec, = struct.unpack_from("<H", d, pe + 6)
    optsz, = struct.unpack_from("<H", d, pe + 20)
    opt = pe + 24
    magic, = struct.unpack_from("<H", d, opt)
    dd = opt + (112 if magic == 0x20B else 96)
    rsrc_rva, rsrc_size = struct.unpack_from("<II", d, dd + 8 * 2)
    secs = []
    s0 = opt + optsz
    for i in range(nsec):
        name = d[s0 + 40 * i:s0 + 40 * i + 8].rstrip(b"\0").decode()
        vsize, va, rawsize, rawptr = struct.unpack_from("<IIII", d, s0 + 40 * i + 8)
        secs.append((name, va, vsize, rawptr, rawsize))

    def off(rva):
        for name, va, vsize, rawptr, rawsize in secs:
            if va <= rva < va + max(vsize, rawsize):
                return rawptr + (rva - va)
        raise ValueError(hex(rva))

    base = off(rsrc_rva)

    def entries(rel):
        nn, ni = struct.unpack_from("<HH", d, base + rel + 12)
        out = []
        for i in range(nn + ni):
            nm, o = struct.unpack_from("<II", d, base + rel + 16 + 8 * i)
            out.append((nm, o))
        return out

    def data(o):
        rva, size, cp, _ = struct.unpack_from("<IIII", d, base + o)
        p = off(rva)
        return d[p:p + size]

    print(f"{path}: {len(d)} bytes, resource section {rsrc_size} bytes")
    icons = {}
    for tnm, to in entries(0):
        t = tnm & 0x7FFFFFFF
        print(f"type {TYPES.get(t, t)}")
        for inm, io_ in entries(to & 0x7FFFFFFF):
            for lnm, lo in entries(io_ & 0x7FFFFFFF):
                blob = data(lo & 0x7FFFFFFF)
                if t == 3:
                    icons[inm & 0x7FFFFFFF] = blob
                elif t == 14:
                    cnt, = struct.unpack_from("<H", blob, 4)
                    print(f"  group id {inm & 0x7FFFFFFF}: {cnt} images")
                    for i in range(cnt):
                        w, h, cc, _, planes, bpp, size, iid = struct.unpack_from("<BBBBHHIH", blob, 6 + 14 * i)
                        print(f"    {w or 256}x{h or 256} {bpp}bpp {size} bytes -> RT_ICON #{iid}")
                elif t == 16:
                    txt = blob.decode("utf-16-le", "replace")
                    keys = ["FileVersion", "ProductVersion", "FileDescription", "ProductName",
                            "CompanyName", "OriginalFilename", "InternalName", "LegalCopyright"]
                    for k in keys:
                        i = txt.find(k)
                        if i < 0:
                            print(f"  {k}: MISSING"); continue
                        rest = txt[i + len(k):].lstrip("\0")
                        val = rest.split("\0")[0]
                        print(f"  {k}: {val}")
                    # fixed file info
                    sig = blob.find(struct.pack("<I", 0xFEEF04BD))
                    if sig >= 0:
                        fvms, fvls, pvms, pvls = struct.unpack_from("<IIII", blob, sig + 8)
                        print(f"  FixedFileInfo FileVersion: {fvms >> 16}.{fvms & 0xFFFF}.{fvls >> 16}.{fvls & 0xFFFF}")
                        print(f"  FixedFileInfo ProductVersion: {pvms >> 16}.{pvms & 0xFFFF}.{pvls >> 16}.{pvls & 0xFFFF}")
    for iid, blob in sorted(icons.items()):
        kind = "PNG" if blob[:4] == b"\x89PNG" else "BMP"
        if kind == "BMP":
            _, w, h2, _, bpp = struct.unpack_from("<IiiHH", blob, 0)
            print(f"  RT_ICON #{iid}: BMP {w}x{h2 // 2} {bpp}bpp {len(blob)} bytes")
        else:
            w, h = struct.unpack_from(">II", blob, 16)
            print(f"  RT_ICON #{iid}: PNG {w}x{h} {len(blob)} bytes")


if __name__ == "__main__":
    main(sys.argv[1])
