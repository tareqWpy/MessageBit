import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def parts(version):
    nums = [int(x) for x in re.findall(r"\d+", version)][:4]
    while len(nums) < 4:
        nums.append(0)
    return tuple(nums)


def write_version_py(version):
    path = os.path.join(HERE, "version.py")
    with open(path, "r", encoding="utf-8") as handle:
        content = handle.read()
    content = re.sub(r'APP_VERSION = "[^"]*"', 'APP_VERSION = "%s"' % version, content)
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(content)


def write_version_info(version, app_name="MessageBit"):
    v = parts(version)
    text = """VSVersionInfo(
  ffi=FixedFileInfo(
    filevers={v}, prodvers={v},
    mask=0x3f, flags=0x0, OS=0x40004, fileType=0x1, subtype=0x0, date=(0, 0)
  ),
  kids=[
    StringFileInfo([
      StringTable('040904B0', [
        StringStruct('CompanyName', '{name}'),
        StringStruct('FileDescription', '{name} - SMS manager'),
        StringStruct('FileVersion', '{ver}'),
        StringStruct('InternalName', '{name}'),
        StringStruct('OriginalFilename', '{name}.exe'),
        StringStruct('ProductName', '{name}'),
        StringStruct('ProductVersion', '{ver}')
      ])
    ]),
    VarFileInfo([VarStruct('Translation', [1033, 1200])])
  ]
)
""".format(v=v, name=app_name, ver=version)
    with open(os.path.join(HERE, "version_info.txt"), "w", encoding="utf-8") as handle:
        handle.write(text)


def main():
    version = sys.argv[1] if len(sys.argv) > 1 else None
    if not version:
        from version import APP_VERSION

        version = APP_VERSION
    write_version_py(version)
    write_version_info(version)
    print("version set to", version)


if __name__ == "__main__":
    main()
