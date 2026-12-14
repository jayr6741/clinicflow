"""Generate native settings from Flutter's own runner templates (no signing secrets)."""
from pathlib import Path
import json
import plistlib
import re
import struct
import zlib

MIN_IOS = "15.0"


def icon_png(path: Path, size: int):
    """Opaque RGB clinic mark; no Flutter default icon or alpha transparency."""
    if not 16 <= size <= 2048:
        raise ValueError("Invalid icon size")
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            dx, dy = abs((x + .5) / size - .5), abs((y + .5) / size - .5)
            # Soft-edged, symmetric medical cross; 1024x1024 source and native variants.
            d = min(max(dx - .105, dy - .29), max(dx - .29, dy - .105))
            blend = max(0, min(1, .5 - d * size))
            bg = (8, 126, 117)
            fg = (255, 255, 255)
            row.extend(round(a + (b-a)*blend) for a,b in zip(bg, fg))
        rows.append(row)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" +
        chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)) +
        chunk(b"IDAT", zlib.compress(b"".join(rows), 9)) + chunk(b"IEND", b""))


def _min_version(value):
    return max((value, MIN_IOS), key=lambda v: tuple(int(x) for x in v.split(".")))


def configure_ios(project: Path, generate_icons=True):
    """Add release/profile/debug entitlements + min OS; fail if runner cannot be identified."""
    ios = project / "ios"
    runner = ios / "Runner"
    info = runner / "Info.plist"
    with info.open("rb") as f:
        plist = plistlib.load(f)
    plist["CFBundleDisplayName"] = "ClinicFlow"
    plist["CFBundleName"] = "ClinicFlow"
    # Use ATS defaults, never add insecure HTTP or TLS exceptions.
    with info.open("wb") as f:
        plistlib.dump(plist, f, sort_keys=False)

    entitlements = runner / "Runner.entitlements"
    ent = plistlib.loads(entitlements.read_bytes()) if entitlements.exists() else {}
    # No cross-app access groups, iCloud sync or embedded team IDs. The
    # Flutter secure storage plugin uses this app's default keychain group.
    ent.setdefault("keychain-access-groups", [])
    entitlements.write_bytes(plistlib.dumps(ent))

    project_file = ios / "Runner.xcodeproj/project.pbxproj"
    original = project_file.read_text()
    count = 0
    def update_block(m):
        nonlocal count
        body = m.group(1)
        body = re.sub(r"IPHONEOS_DEPLOYMENT_TARGET\s*=\s*([0-9.]+);",
            lambda match: "IPHONEOS_DEPLOYMENT_TARGET = " + _min_version(match.group(1)) + ";", body)
        if re.search(r'INFOPLIST_FILE\s*=\s*"?Runner/Info\.plist"?;', body):
            count += 1
            if re.search(r"CODE_SIGN_ENTITLEMENTS\s*=", body):
                # Preserve existing custom entitlements file instead of silently rewriting signing.
                match = re.search(r'CODE_SIGN_ENTITLEMENTS\s*=\s*"?([^";]+)"?;', body)
                if not match or match.group(1).strip() != "Runner/Runner.entitlements":
                    raise ValueError("Runner has custom entitlements; merge keychain capability manually.")
            else:
                body += "\n\t\t\t\tCODE_SIGN_ENTITLEMENTS = Runner/Runner.entitlements;"
            if not re.search(r"IPHONEOS_DEPLOYMENT_TARGET\s*=", body):
                body += "\n\t\t\t\tIPHONEOS_DEPLOYMENT_TARGET = " + MIN_IOS + ";"
        return "buildSettings = {" + body + "\n" + m.group(2) + "};"
    updated = re.sub(r"buildSettings\s*=\s*\{(.*?)\n([ \t]*)\};",
        update_block, original, flags=re.S)
    if count < 3:
        raise ValueError("Could not locate all Runner build configurations. "
                         "Set Code Signing Entitlements in Xcode to Runner/Runner.entitlements.")
    project_file.write_text(updated)

    # Some newer Flutter templates use Swift package integration instead.
    podfile = ios / "Podfile"
    if podfile.exists():
        raw = podfile.read_text()
        raw = re.sub(r"(?m)^\s*#?\s*platform\s*:ios\s*,\s*['\"]([0-9.]+)['\"]\s*$",
            lambda m: "platform :ios, '" + _min_version(m.group(1)) + "'", raw, count=1)
        if not re.search(r"(?m)^\s*platform\s*:ios", raw):
            raw = "platform :ios, '" + MIN_IOS + "'\n" + raw
        podfile.write_text(raw)
    framework = ios / "Flutter/AppFrameworkInfo.plist"
    if framework.exists():
        data = plistlib.loads(framework.read_bytes())
        data["MinimumOSVersion"] = _min_version(str(data.get("MinimumOSVersion", MIN_IOS)))
        framework.write_bytes(plistlib.dumps(data, sort_keys=False))

    if generate_icons:
        icons = runner / "Assets.xcassets/AppIcon.appiconset"
        images = json.loads((icons / "Contents.json").read_text())
        generated = {}
        for image in images["images"]:
            if "size" not in image:
                continue
            size = round(float(image["size"].split("x")[0]) * float(image.get("scale", "1x").rstrip("x")))
            if not image.get("filename"):
                image["filename"] = f"ClinicFlow-{size}-{len(generated)}.png"
            filename = image["filename"]
            if size not in generated:
                icon_png(icons / filename, size)
                generated[size] = (icons / filename).read_bytes()
            else:
                (icons / filename).write_bytes(generated[size])
        # Standard template declares a 1024px App Store icon. If absent, provide it.
        if 1024 not in generated:
            filename = "ClinicFlow-AppStore.png"
            icon_png(icons / filename, 1024)
            images["images"].append({"filename": filename, "idiom": "ios-marketing", "scale": "1x", "size": "1024x1024"})
        (icons / "Contents.json").write_text(json.dumps(images, indent=2) + "\n")


def configure_android_icons(project: Path):
    resources = project / "android/app/src/main/res"
    for folder, size in {"mdpi":48, "hdpi":72, "xhdpi":96, "xxhdpi":144, "xxxhdpi":192}.items():
        path = resources / f"mipmap-{folder}/ic_launcher.png"
        if path.exists():
            icon_png(path, size)
