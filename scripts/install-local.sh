#!/bin/bash
# 把本地构建产物安装进 OpenCode 的 npm 插件缓存（与 opencode plugin add 的
# 安装结构一致），供以 "@gyt-lucas/opencode-usage@<版本>" 形式加载。
# 用法：scripts/install-local.sh   （先跑 node .github/scripts/build.mjs）
set -euo pipefail
cd "$(dirname "$0")/.."

NAME=$(node -p "require('./package.json').name")
VERSION=$(node -p "require('./package.json').version")
SCOPE_DIR="$HOME/.cache/opencode/npm/${NAME%@*}/"
[ "$SCOPE_DIR" = "$HOME/.cache/opencode/npm/@gyt-lucas/" ] || SCOPE_DIR="$HOME/.cache/opencode/npm/"
DEST_ROOT="${SCOPE_DIR}${NAME#@gyt-lucas/}@latest"
[ "${NAME:0:1}" = "@" ] && DEST_ROOT="$HOME/.cache/opencode/npm/$NAME@latest"

TS=$(date +%s)000
DEST="$DEST_ROOT/$TS"
mkdir -p "$DEST/node_modules/$NAME"
printf '{"dependencies":{"%s":"%s"}}\n' "$NAME" "$VERSION" > "$DEST/package.json"
cp package.json README.md LICENSE "$DEST/node_modules/$NAME/"
cp -R dist "$DEST/node_modules/$NAME/dist"

# 清掉旧的本地安装目录，只留最新
for d in "$DEST_ROOT"/*/; do
  [ "$d" = "$DEST/" ] || rm -rf "$d"
done

echo "已安装: $DEST"
echo "确认 opencode.json 的 plugins 里有: \"$NAME@$VERSION\""
