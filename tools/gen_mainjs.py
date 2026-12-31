"""Copy Nalivy Core main.js into the extension and regenerate MainJs.java.

Usage:
    python tools/gen_mainjs.py [path/to/main.js]
Default source: ../../../Nalivy-Private/base/nalivy-core/main.js relative to this repo.
"""
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_SRC = os.path.normpath(os.path.join(ROOT, "..", "..", "Nalivy-Private", "base", "nalivy-core", "main.js"))
RES_DIR = os.path.join(ROOT, "ext", "src", "main", "resources", "nalivy")
JAVA_OUT = os.path.join(
    ROOT, "ext", "src", "main", "java", "dev", "brahmkshatriya", "echo",
    "extension", "nalivycore", "MainJs.java"
)
CHUNK = 30000


def java_string(text):
    out = []
    for ch in text:
        if ch == "\\":
            out.append("\\\\")
        elif ch == '"':
            out.append('\\"')
        elif ch == "\n":
            out.append("\\n")
        elif ch == "\r":
            continue
        elif ch == "\t":
            out.append("\\t")
        elif ord(ch) < 32 or ord(ch) > 126:
            out.append("\\u%04x" % ord(ch))
        else:
            out.append(ch)
    return "".join(out)


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SRC
    with open(src, "r", encoding="utf-8") as f:
        text = f.read()
    os.makedirs(RES_DIR, exist_ok=True)
    with open(os.path.join(RES_DIR, "main.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    chunks = [text[i:i + CHUNK] for i in range(0, len(text), CHUNK)]
    lines = [
        "package dev.brahmkshatriya.echo.extension.nalivycore;",
        "",
        "/** Generated from Nalivy Core base/nalivy-core/main.js by tools/gen_mainjs.py. Do not edit by hand. */",
        "public final class MainJs {",
        "    private MainJs() {}",
    ]
    for i, chunk in enumerate(chunks):
        lines.append('    private static final String C%d = "%s";' % (i, java_string(chunk)))
    lines.append("")
    lines.append("    public static String text() {")
    lines.append("        StringBuilder sb = new StringBuilder(%d);" % len(text))
    for i in range(len(chunks)):
        lines.append("        sb.append(C%d);" % i)
    lines.append("        return sb.toString();")
    lines.append("    }")
    lines.append("}")
    lines.append("")
    with open(JAVA_OUT, "w", encoding="utf-8", newline="\r\n") as f:
        f.write("\n".join(lines))
    print("main.js: %d bytes, %d chunks -> %s" % (len(text.encode("utf-8")), len(chunks), JAVA_OUT))


if __name__ == "__main__":
    main()
