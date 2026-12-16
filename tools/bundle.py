"""Create portable Windows and browser packages from the built app (stdlib only)."""
from argparse import ArgumentParser
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo
import hashlib
import json
import shutil


ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
VERSION = json.loads((SRC / 'package.json').read_text(encoding='utf-8'))['version']
BASE = 'Ciyu-' + VERSION + '-'
PROJECT = 'https://github.com/ChengBlack111223/ciyu'
RELEASE = f'{PROJECT}/releases/download/v{VERSION}/'
WEB = BASE + 'Web.zip'
WINDOWS = BASE + 'Windows-x64.zip'
SOURCE = BASE + 'Source.zip'


def checksum(path):
    digest = hashlib.sha256()
    with path.open('rb') as handle:
        for buf in iter(lambda: handle.read(1024 * 1024), b''):
            digest.update(buf)
    return digest.hexdigest()


def note(desktop):
    start = (
        '请先解压整个压缩包，双击「词屿.exe」。\n'
        '适用于 Windows x64，需要 .NET Framework 4.8 和 Microsoft Edge WebView2 运行时。\n'
        '本版免安装，尚未进行数字签名。首次启动会在当前用户目录准备资源。\n'
        '学习进度保存在 %LOCALAPPDATA%\\Ciyu\\progress.json。\n'
        '旧版用户请先导出 JSON 备份并退出，再运行新版。'
    ) if desktop else (
        '请先解压整个压缩包，用新版 Chrome 或 Edge 打开「词屿网页版.html」。\n'
        '页面内含词典与语音识别模型，首次打开请稍候。无需启动服务器。\n'
        '进度保存在当前浏览器。移动网页、清除浏览数据或更换浏览器前，请先导出备份。'
    )
    return (
        f'词屿 {VERSION}\n\n{start}\n\n'
        '初次使用可以打开「词屿上手指南.html」，试听四种声线并查看九个学习场景。\n'
        '两个版本之间可以用「设置」中的 JSON 备份迁移，进度不会自动同步。\n'
        '阅读更新、查词、翻译和在线播音会访问第三方服务。录音在本机识别。使用 AI 搜文、摘词、创作或批改时，相关文字会发给所选服务商，口语批改还会发送计时信息。请自备 API Key，服务商可能计费。\n\n'
        '用于个人非商业学习。第三方数据、语音和组件适用各自许可，见 Notices.txt。\n'
        f'项目主页　{PROJECT}\n版本下载　{PROJECT}/releases/tag/v{VERSION}\n'
    ).replace('\n', '\r\n').encode('utf-8-sig')


def windows_guide(doc):
    # The portable Windows archive has no web app alongside it.
    changes = {
        'href="./词屿网页版.html"': 'href="' + RELEASE + WEB + '"',
        '>打开网页版 ': '>下载网页版 ',
        '或打开同目录中的网页版。': '也可以单独下载网页版。',
    }
    for before, after in changes.items():
        if doc.count(before) != 1:
            raise ValueError('Please check the guide link before shipping')
        doc = doc.replace(before, after)
    return doc


def create(folder, destination, desktop):
    name = WINDOWS if desktop else WEB
    app = 'Ciyu.exe' if desktop else 'index.html'
    label = '词屿.exe' if desktop else '词屿网页版.html'
    files = {
        label: folder / app,
        '使用说明.txt': note(desktop),
        'Notices.txt': folder / 'Notices.txt',
        '词屿上手指南.html': windows_guide((folder / 'guide.html').read_text(encoding='utf-8')).encode('utf-8')
        if desktop else folder / 'guide.html',
    }
    target = destination / name
    with ZipFile(target, 'x') as archive:
        for label, source in files.items():
            info = ZipInfo(Path(name).stem + '/' + label, (2026, 12, 16, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            info.create_system = 3
            info.external_attr = (0o100644 << 16)
            with archive.open(info, 'w') as dest:
                if isinstance(source, bytes):
                    dest.write(source)
                else:
                    with source.open('rb') as handle:
                        shutil.copyfileobj(handle, dest, length=1024*1024)
    with ZipFile(target) as archive:
        if len(archive.namelist()) != len(files) or archive.testzip():
            raise ValueError('Archive verification failed')
    print(name, target.stat().st_size, checksum(target), flush=True)
    return target


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--built', default=SRC, type=Path, help='directory with Ciyu.exe, index.html, guide.html and Notices.txt')
    parser.add_argument('--dest', default=ROOT / 'dist', type=Path, help='empty output directory')
    args = parser.parse_args()
    args.dest.mkdir(parents=True, exist_ok=True)
    files = [create(args.built, args.dest, True), create(args.built, args.dest, False)]
    source = args.dest / SOURCE
    if source.is_file():
        files.append(source)
    with (args.dest / 'SHA256SUMS.txt').open('x', encoding='ascii', newline='\n') as handle:
        for item in files:
            handle.write(f'{checksum(item)}  {item.name}\n')


if __name__ == '__main__':
    main()
