# Builds hostile and ordinary archive fixtures for the archive-security tests. Run by the test suite.
import sys, os, zipfile, tarfile, io, subprocess, gzip, bz2, lzma, stat
out = sys.argv[1]; sevenza = sys.argv[2]
os.makedirs(out, exist_ok=True)
proj = {
  "demo/README.md": "# Demo\nA tiny Java project.\n",
  "demo/pom.xml": "<project><dependencies><dependency><artifactId>junit</artifactId></dependency></dependencies></project>",
  "demo/src/main/java/App.java": "package demo;\npublic class App { public static void main(String[] a){ System.out.println(new Helper().greet()); } }\n",
  "demo/src/main/java/Helper.java": "package demo;\nclass Helper { String greet(){ return \"pinkunicorn\"; } }\n",
  "demo/node_modules/junk/index.js": "console.log('dependency junk')\n",
  "demo/logo.png": "\x89PNG fake",
}
def write_zip(path, extra=None, entries=proj):
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for k, v in entries.items(): z.writestr(k, v)
        if extra: extra(z)
write_zip(f"{out}/project.zip")
# ZIP Slip
def slip(z): z.writestr("../../evil.txt", "owned")
write_zip(f"{out}/zipslip.zip", slip)
def slip2(z): z.writestr("/etc/cron.d/evil", "owned")
write_zip(f"{out}/absolute.zip", slip2)
# symlink member
def link(z):
    zi = zipfile.ZipInfo("demo/link-to-passwd"); zi.create_system = 3; zi.external_attr = (stat.S_IFLNK | 0o777) << 16
    z.writestr(zi, "/etc/passwd")
write_zip(f"{out}/symlink.zip", link)
# decompression bomb: 700 MB of zeros (~0.7 MB compressed, ratio >> 100)
with zipfile.ZipFile(f"{out}/bomb.zip", "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    with z.open("zeros.txt", "w", force_zip64=True) as f:
        chunk = b"0" * (1024 * 1024)
        for _ in range(700): f.write(chunk)
# tar family
def mktar(fileobj_factory, path):
    with fileobj_factory(path) as raw:
        with tarfile.open(fileobj=raw, mode="w") as t:
            for k, v in proj.items():
                ti = tarfile.TarInfo(k); b = v.encode("latin1"); ti.size = len(b); t.addfile(ti, io.BytesIO(b))
mktar(lambda p: open(p, "wb"), f"{out}/project.tar")
mktar(lambda p: gzip.open(p, "wb"), f"{out}/project.tar.gz")
mktar(lambda p: gzip.open(p, "wb"), f"{out}/project.tgz")
mktar(lambda p: bz2.open(p, "wb"), f"{out}/project.tar.bz2")
mktar(lambda p: lzma.open(p, "wb"), f"{out}/project.tar.xz")
with gzip.open(f"{out}/notes.txt.gz", "wb") as g: g.write(b"single gzipped file about marshmallows\n")
# 7z + encrypted variants via 7za
d = f"{out}/_src"; os.makedirs(d, exist_ok=True)
for k, v in proj.items():
    pth = os.path.join(d, k); os.makedirs(os.path.dirname(pth), exist_ok=True); open(pth, "w", encoding="latin1").write(v)
subprocess.run([sevenza, "a", "-bd", "-y", f"{out}/project.7z", f"{d}/demo"], check=True, capture_output=True)
subprocess.run([sevenza, "a", "-bd", "-y", "-psecret123", "-mhe=on", f"{out}/enc.7z", f"{d}/demo"], check=True, capture_output=True)
subprocess.run([sevenza, "a", "-bd", "-y", "-tzip", "-psecret123", "-mem=AES256", f"{out}/enc.zip", f"{d}/demo"], check=True, capture_output=True)
open(f"{out}/notzip.zip", "wb").write(b"this is definitely not a zip file" * 10)
# --- Hand-built RAR4 (method 0x30 "store") archives: no rar tool is available to create real ones. ---
import struct, zlib
def rar4(files):
    def blk(t, flags, body, add=b""):
        raw = struct.pack("<BHH", t, flags, 7 + len(body)) + body
        return struct.pack("<H", zlib.crc32(raw) & 0xFFFF) + raw + add
    data = b"Rar!\x1a\x07\x00" + blk(0x73, 0, struct.pack("<HI", 0, 0))
    for name, content in files.items():
        nb = name.encode(); c = content.encode()
        body = struct.pack("<IIBIIBBHI", len(c), len(c), 3, zlib.crc32(c) & 0xFFFFFFFF, 0x5A210000, 20, 0x30, len(nb), 0o100644) + nb
        data += blk(0x74, 0x8000, body, c)
        # ADD_SIZE lives in the header body for LONG_BLOCK files: PACK_SIZE is the first field (already len(c))
    return data + bytes.fromhex("c43d7b00400700")
open(f"{out}/project.rar", "wb").write(rar4(proj))
open(f"{out}/rarslip.rar", "wb").write(rar4({"../../evil-rar.txt": "owned", **proj}))
print("fixtures ok")
