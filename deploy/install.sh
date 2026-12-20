#!/usr/bin/env bash
set -euo pipefail

REPO="dingba809/china-ex-city"
INSTALL_DIR="${INSTALL_DIR:-/opt/china-ex-city}"
PORT="${PORT:-8088}"
RELEASE_TAG="${RELEASE_TAG:-latest}"
GH_MIRROR="${GH_MIRROR:-}"
LOCAL_TARBALL="${LOCAL_TARBALL:-}"
SKIP_NGINX="${SKIP_NGINX:-0}"
FORCE_NGINX="${FORCE_NGINX:-0}"
USE_DOCKER="${USE_DOCKER:-0}"
NGINX_IMAGE="${NGINX_IMAGE:-nginx:alpine}"
CONTAINER_NAME="${CONTAINER_NAME:-china-ex-city}"
IMMICH_URL="${IMMICH_URL:-}"
IMMICH_UPSTREAM=""
UNINSTALL=0

usage() {
  cat <<'EOF'
china-ex-city 一键安装 / 更新脚本（下载 GitHub Release 静态产物并配置 Nginx 或 Docker）

用法:
  install.sh [选项]

选项:
  -d, --dir <路径>       安装目录（默认: /opt/china-ex-city）
  -p, --port <端口>      Nginx 监听端口（默认: 8088）
  -t, --tag <标签>       指定 Release 标签（默认: latest）
      --mirror <前缀>    GitHub 下载镜像前缀（如: https://gh-proxy.com/）
      --tarball <文件>   使用本地已下载的 china-ex-city-dist.tar.gz 离线安装
      --docker           使用 Docker 运行 nginx:alpine 容器托管（免装宿主机 Nginx）
      --image <镜像>     配合 --docker 指定镜像（默认: nginx:alpine）
      --name <容器名>    配合 --docker 指定容器名（默认: china-ex-city）
      --immich <地址>    配置同源 Immich 反向代理免 CORS（如: http://192.168.0.248:2283）
      --no-nginx         仅部署静态文件到 <路径>/dist，不安装或修改 Nginx
      --force-nginx      覆盖已存在的 china-ex-city Nginx 站点配置
      --uninstall        卸载安装目录及本脚本创建的 Nginx 配置 / 容器
  -h, --help             显示帮助信息

环境变量:
  INSTALL_DIR, PORT, RELEASE_TAG, GH_MIRROR, LOCAL_TARBALL, SKIP_NGINX, FORCE_NGINX, USE_DOCKER, NGINX_IMAGE, CONTAINER_NAME, IMMICH_URL

示例:
  curl -fsSL https://raw.githubusercontent.com/dingba809/china-ex-city/main/deploy/install.sh | bash
  curl -fsSL https://raw.githubusercontent.com/dingba809/china-ex-city/main/deploy/install.sh | bash -s -- --docker -p 9000 --immich http://192.168.0.248:2283
  curl -fsSL https://raw.githubusercontent.com/dingba809/china-ex-city/main/deploy/install.sh | bash -s -- -p 9000
  bash deploy/install.sh --tarball /tmp/china-ex-city-dist.tar.gz
EOF
}

die() {
  printf '[ERROR] %s\n' "$*" >&2
  exit 1
}

info() {
  printf '[INFO] %s\n' "$*"
}

warn() {
  printf '[WARN] %s\n' "$*" >&2
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    -d|--dir)
      [ "$#" -ge 2 ] || die "$1 需要一个路径参数"
      INSTALL_DIR="$2"
      shift 2
      ;;
    -p|--port)
      [ "$#" -ge 2 ] || die "$1 需要一个端口参数"
      PORT="$2"
      shift 2
      ;;
    -t|--tag)
      [ "$#" -ge 2 ] || die "$1 需要一个标签参数"
      RELEASE_TAG="$2"
      shift 2
      ;;
    --mirror)
      [ "$#" -ge 2 ] || die "$1 需要一个镜像前缀参数"
      GH_MIRROR="$2"
      shift 2
      ;;
    --tarball)
      [ "$#" -ge 2 ] || die "$1 需要一个文件路径参数"
      LOCAL_TARBALL="$2"
      shift 2
      ;;
    --docker)
      USE_DOCKER=1
      shift
      ;;
    --image)
      [ "$#" -ge 2 ] || die "$1 需要一个镜像参数"
      NGINX_IMAGE="$2"
      shift 2
      ;;
    --name)
      [ "$#" -ge 2 ] || die "$1 需要一个容器名参数"
      CONTAINER_NAME="$2"
      shift 2
      ;;
    --immich)
      [ "$#" -ge 2 ] || die "$1 需要一个 Immich 地址参数"
      IMMICH_URL="$2"
      FORCE_NGINX=1
      shift 2
      ;;
    --no-nginx)
      SKIP_NGINX=1
      shift
      ;;
    --force-nginx)
      FORCE_NGINX=1
      shift
      ;;
    --uninstall)
      UNINSTALL=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "未知参数: $1（使用 --help 查看用法）"
      ;;
  esac
done

# 校验 PORT（1..65535 的纯整数）
if ! [[ "$PORT" =~ ^[0-9]+$ ]] || [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then
  die "无效端口: ${PORT}（必须是 1-65535 之间的整数）"
fi

# 校验并规范化 IMMICH_URL（若提供则强制更新 Nginx 配置写入反代）
if [ -n "$IMMICH_URL" ]; then
  FORCE_NGINX=1
  IMMICH_URL="$(printf '%s' "$IMMICH_URL" | sed -E 's#/+$##; s#/[Aa][Pp][Ii]$##')"
  IMMICH_URL_RE='^https?://[]A-Za-z0-9._:@[-]+(/[A-Za-z0-9._~/-]*)?$'
  if ! [[ "$IMMICH_URL" =~ $IMMICH_URL_RE ]]; then
    die "无效的 Immich 地址: ${IMMICH_URL}（需以 http:// 或 https:// 开头，例如 http://192.168.0.248:2283）"
  fi
  IMMICH_UPSTREAM="$IMMICH_URL"
  if [ "$USE_DOCKER" = "1" ] && [[ "$IMMICH_UPSTREAM" =~ ^(https?://)(127\.0\.0\.1|localhost)(:[0-9]+)?(/.*)?$ ]]; then
    IMMICH_UPSTREAM="${BASH_REMATCH[1]}host.docker.internal${BASH_REMATCH[3]}${BASH_REMATCH[4]}"
    warn "Docker 模式下已将反代上游自动转换为 ${IMMICH_UPSTREAM}；浏览器点击跳转照片建议使用局域网 IP（如 http://192.168.0.248:2283）"
  fi
fi

# 校验并规范化 INSTALL_DIR
[ -n "$INSTALL_DIR" ] || die "安装目录不能为空"
case "$INSTALL_DIR" in
  /*) ;;
  *) die "安装目录必须是绝对路径: ${INSTALL_DIR}" ;;
esac
while [ "${INSTALL_DIR}" != "/" ] && [[ "$INSTALL_DIR" == */ ]]; do
  INSTALL_DIR="${INSTALL_DIR%/}"
done
[ "$INSTALL_DIR" != "/" ] || die "安装目录不能是根目录 /"

# 提权辅助
SUDO=""
if [ "$(id -u)" -ne 0 ]; then
  if command -v sudo >/dev/null 2>&1; then
    SUDO="sudo"
  else
    die "当前不是 root 用户，且系统未安装 sudo"
  fi
fi

run_root() {
  if [ -n "$SUDO" ]; then
    "$SUDO" "$@"
  else
    "$@"
  fi
}

run_docker() {
  if [ "$(id -u)" -eq 0 ] || docker info >/dev/null 2>&1; then
    docker "$@"
  else
    run_root docker "$@"
  fi
}

reload_nginx() {
  if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then
    if run_root systemctl is-active --quiet nginx; then
      run_root systemctl reload nginx
    else
      run_root systemctl enable --now nginx
    fi
  elif command -v service >/dev/null 2>&1; then
    run_root service nginx reload || run_root service nginx start
  else
    run_root nginx -s reload || run_root nginx
  fi
}

verify_sha256() {
  local dir="$1"
  local sha_file="$2"
  if command -v sha256sum >/dev/null 2>&1; then
    (cd "$dir" && sha256sum -c "$sha_file")
  elif command -v shasum >/dev/null 2>&1; then
    (cd "$dir" && shasum -a 256 -c "$sha_file")
  else
    warn "系统未找到 sha256sum 或 shasum，跳过校验"
  fi
}

install_nginx_pkg() {
  info "未检测到 Nginx，正在自动安装..."
  if command -v apt-get >/dev/null 2>&1; then
    run_root apt-get update || warn "部分第三方 APT 源更新失败，继续尝试安装 nginx..."
    run_root env DEBIAN_FRONTEND=noninteractive apt-get install -y nginx
  elif command -v dnf >/dev/null 2>&1; then
    run_root dnf install -y nginx
  elif command -v yum >/dev/null 2>&1; then
    run_root yum install -y nginx
  elif command -v apk >/dev/null 2>&1; then
    run_root apk add --no-cache nginx
  else
    die "无法识别包管理器，请手动安装 Nginx 后重试，或加上 --no-nginx"
  fi
}

print_nginx_snippet() {
  local listen_port="${1:-$PORT}"
  local doc_root="${2:-${INSTALL_DIR}/dist}"
  cat <<NGINX
server {
    listen ${listen_port};
    server_name _;

    root ${doc_root};
    index index.html;

    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml font/woff2;

    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header X-Frame-Options "SAMEORIGIN" always;

    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    location /fonts/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
NGINX
  if [ -n "$IMMICH_URL" ]; then
    cat <<NGINX

    location = /immich-proxy.json {
        default_type application/json;
        add_header Cache-Control "no-store" always;
        return 200 '{"proxyBase":"/immich-api","url":"${IMMICH_URL}"}';
    }

    location /immich-api/api/ {
        proxy_pass ${IMMICH_UPSTREAM}/api/;
        proxy_http_version 1.1;
        proxy_set_header Host \$proxy_host;
        proxy_set_header x-immich-target "";
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_ssl_server_name on;
        proxy_read_timeout 120s;
    }
NGINX
  fi
  cat <<NGINX

    location / {
        try_files \$uri \$uri/ =404;
    }
}
NGINX
}

# 卸载模式
if [ "$UNINSTALL" = "1" ]; then
  info "正在卸载 china-ex-city..."
  if command -v docker >/dev/null 2>&1; then
    if [ "$USE_DOCKER" = "1" ]; then
      if run_docker inspect "$CONTAINER_NAME" >/dev/null 2>&1; then
        run_docker rm -f "$CONTAINER_NAME" >/dev/null
        info "已移除 Docker 容器 ${CONTAINER_NAME}"
      fi
    elif docker info >/dev/null 2>&1 && docker inspect "$CONTAINER_NAME" >/dev/null 2>&1; then
      docker rm -f "$CONTAINER_NAME" >/dev/null
      info "已移除 Docker 容器 ${CONTAINER_NAME}"
    fi
  fi
  NGINX_REMOVED=0
  if [ "$SKIP_NGINX" = "0" ]; then
    for f in \
      /etc/nginx/conf.d/china-ex-city.conf \
      /etc/nginx/sites-enabled/china-ex-city \
      /etc/nginx/sites-available/china-ex-city
    do
      if [ -e "$f" ] || [ -L "$f" ]; then
        run_root rm -f "$f"
        info "已移除 ${f}"
        NGINX_REMOVED=1
      fi
    done
    if [ "$NGINX_REMOVED" = "1" ] && command -v nginx >/dev/null 2>&1; then
      run_root nginx -t
      reload_nginx
    fi
  fi
  if [ -e "$INSTALL_DIR" ]; then
    run_root rm -rf "$INSTALL_DIR"
    info "已删除 ${INSTALL_DIR}"
  else
    info "安装目录不存在，无需删除: ${INSTALL_DIR}"
  fi
  info "卸载完成"
  exit 0
fi

# 检查基础依赖
command -v tar >/dev/null 2>&1 || die "缺少依赖: tar"
if [ -z "$LOCAL_TARBALL" ]; then
  command -v curl >/dev/null 2>&1 || die "缺少依赖: curl"
fi

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

# 获取压缩包
if [ -n "$LOCAL_TARBALL" ]; then
  [ -f "$LOCAL_TARBALL" ] || die "找不到本地压缩包: ${LOCAL_TARBALL}"
  ARCHIVE="$LOCAL_TARBALL"
  info "使用本地压缩包: ${ARCHIVE}"
else
  if [ "$RELEASE_TAG" = "latest" ]; then
    BASE_URL="https://github.com/${REPO}/releases/latest/download"
  else
    BASE_URL="https://github.com/${REPO}/releases/download/${RELEASE_TAG}"
  fi
  if [ -n "$GH_MIRROR" ]; then
    BASE_URL="${GH_MIRROR%/}/${BASE_URL}"
  fi
  TAR_URL="${BASE_URL}/china-ex-city-dist.tar.gz"
  SHA_URL="${BASE_URL}/china-ex-city-dist.tar.gz.sha256"

  info "正在下载静态产物: ${TAR_URL}"
  curl -fSL --retry 3 --connect-timeout 15 "$TAR_URL" -o "$TMP_DIR/china-ex-city-dist.tar.gz"
  curl -fSL --retry 3 --connect-timeout 15 "$SHA_URL" -o "$TMP_DIR/china-ex-city-dist.tar.gz.sha256"
  info "正在校验 SHA256..."
  verify_sha256 "$TMP_DIR" "china-ex-city-dist.tar.gz.sha256"
  ARCHIVE="$TMP_DIR/china-ex-city-dist.tar.gz"
fi

# 解压并校验关键入口文件
info "正在解压并验证产物..."
mkdir -p "$TMP_DIR/dist"
tar -xzf "$ARCHIVE" -C "$TMP_DIR/dist"
[ -f "$TMP_DIR/dist/index.html" ] || die "压缩包缺少 index.html"
[ -f "$TMP_DIR/dist/en/index.html" ] || die "压缩包缺少 en/index.html"

# 原子切换 dist 目录
info "正在部署到 ${INSTALL_DIR}/dist ..."
run_root mkdir -p "$INSTALL_DIR"
run_root rm -rf "$INSTALL_DIR/dist.new" "$INSTALL_DIR/dist.old"
run_root cp -a "$TMP_DIR/dist" "$INSTALL_DIR/dist.new"
run_root chmod -R a+rX "$INSTALL_DIR/dist.new"
if [ -d "$INSTALL_DIR/dist" ]; then
  run_root mv "$INSTALL_DIR/dist" "$INSTALL_DIR/dist.old"
fi
run_root mv "$INSTALL_DIR/dist.new" "$INSTALL_DIR/dist"
run_root rm -rf "$INSTALL_DIR/dist.old"

# 配置并重载 Nginx 或启动 Docker 容器
NGINX_CONF=""
ACTIVE_PORT="$PORT"
if [ "$USE_DOCKER" = "1" ]; then
  command -v docker >/dev/null 2>&1 || die "未检测到 docker，请先安装 Docker 或去掉 --docker 使用宿主机 Nginx"
  DOCKER_CONF="${INSTALL_DIR}/nginx.conf"
  if [ ! -f "$DOCKER_CONF" ] || [ "$FORCE_NGINX" = "1" ]; then
    print_nginx_snippet 80 "/srv/china-ex-city/dist" > "$TMP_DIR/china-ex-city.conf"
    run_root cp "$TMP_DIR/china-ex-city.conf" "$DOCKER_CONF"
    run_root chmod 644 "$DOCKER_CONF"
    info "已写入 Docker Nginx 配置: ${DOCKER_CONF}"
  else
    info "保留已有 Docker Nginx 配置: ${DOCKER_CONF}（如需覆盖请加 --force-nginx）"
  fi
  info "正在启动 Docker 容器 ${CONTAINER_NAME} (${NGINX_IMAGE}) -> 端口 ${PORT}..."
  run_docker rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
  run_docker run -d \
    --name "$CONTAINER_NAME" \
    --restart unless-stopped \
    --add-host=host.docker.internal:host-gateway \
    -p "${PORT}:80" \
    -v "${INSTALL_DIR}:/srv/china-ex-city:ro" \
    -v "${DOCKER_CONF}:/etc/nginx/conf.d/default.conf:ro" \
    "$NGINX_IMAGE" >/dev/null
  NGINX_CONF="$DOCKER_CONF"
  ACTIVE_PORT="$PORT"
elif [ "$SKIP_NGINX" = "0" ]; then
  if ! command -v nginx >/dev/null 2>&1; then
    install_nginx_pkg
  fi

  NGINX_LINK=""
  if [ -d /etc/nginx/conf.d ] && { [ ! -f /etc/nginx/nginx.conf ] || grep -Eq 'include[[:space:]]+/etc/nginx/conf\.d/\*\.conf' /etc/nginx/nginx.conf; }; then
    NGINX_CONF="/etc/nginx/conf.d/china-ex-city.conf"
  elif [ -d /etc/nginx/sites-available ] && [ -d /etc/nginx/sites-enabled ]; then
    NGINX_CONF="/etc/nginx/sites-available/china-ex-city"
    NGINX_LINK="/etc/nginx/sites-enabled/china-ex-city"
  fi

  if [ -z "$NGINX_CONF" ]; then
    warn "未检测到标准的 /etc/nginx/conf.d 或 /etc/nginx/sites-available 目录，请手动将以下配置加入 Nginx："
    print_nginx_snippet
  else
    WROTE_CONF=0
    HAD_BACKUP=0
    HAD_LINK=0
    if [ ! -f "$NGINX_CONF" ] || [ "$FORCE_NGINX" = "1" ]; then
      if [ -f "$NGINX_CONF" ]; then
        run_root cp -a "$NGINX_CONF" "$TMP_DIR/nginx.conf.bak"
        HAD_BACKUP=1
      fi
      if [ -n "$NGINX_LINK" ] && { [ -e "$NGINX_LINK" ] || [ -L "$NGINX_LINK" ]; }; then
        HAD_LINK=1
      fi
      print_nginx_snippet > "$TMP_DIR/china-ex-city.conf"
      run_root cp "$TMP_DIR/china-ex-city.conf" "$NGINX_CONF"
      run_root chmod 644 "$NGINX_CONF"
      if [ -n "$NGINX_LINK" ]; then
        run_root ln -sfn "$NGINX_CONF" "$NGINX_LINK"
      fi
      WROTE_CONF=1
      info "已写入 Nginx 配置: ${NGINX_CONF}"
    else
      info "保留已有 Nginx 配置: ${NGINX_CONF}（如需覆盖请加 --force-nginx）"
      DETECTED_PORT="$(grep -Eo 'listen[[:space:]]+[0-9]+' "$NGINX_CONF" | head -n 1 | awk '{print $2}' || true)"
      if [ -n "$DETECTED_PORT" ]; then
        ACTIVE_PORT="$DETECTED_PORT"
      fi
    fi

    if ! run_root nginx -t; then
      if [ "$WROTE_CONF" = "1" ]; then
        if [ "$HAD_BACKUP" = "1" ]; then
          run_root cp -a "$TMP_DIR/nginx.conf.bak" "$NGINX_CONF"
        else
          run_root rm -f "$NGINX_CONF"
        fi
        if [ -n "$NGINX_LINK" ] && [ "$HAD_LINK" = "0" ]; then
          run_root rm -f "$NGINX_LINK"
        fi
      fi
      die "Nginx 配置校验失败，已回滚本次修改"
    fi

    reload_nginx
    info "Nginx 已重载"
  fi
fi

# 输出部署信息
HOST_IP="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
[ -n "$HOST_IP" ] || HOST_IP="<服务器IP>"

echo ""
echo "========================================"
echo " china-ex-city 部署完成"
echo "========================================"
echo " 静态目录: ${INSTALL_DIR}/dist"
IMMICH_ARG=""
if [ -n "$IMMICH_URL" ]; then
  IMMICH_ARG=" --immich ${IMMICH_URL}"
fi
if [ "$USE_DOCKER" = "1" ]; then
  echo " Docker 容器: ${CONTAINER_NAME} (${NGINX_IMAGE})"
  echo " Nginx 配置: ${NGINX_CONF}"
  [ -n "$IMMICH_URL" ] && echo " Immich 反代: /immich-api -> ${IMMICH_UPSTREAM}"
  echo " 访问地址: http://${HOST_IP}:${ACTIVE_PORT}/"
  echo " 英文版:   http://${HOST_IP}:${ACTIVE_PORT}/en/"
  echo " 更新命令: curl -fsSL https://raw.githubusercontent.com/${REPO}/main/deploy/install.sh | bash -s -- --docker -p ${ACTIVE_PORT}${IMMICH_ARG}"
elif [ "$SKIP_NGINX" = "0" ] && [ -n "$NGINX_CONF" ]; then
  echo " Nginx 配置: ${NGINX_CONF}"
  [ -n "$IMMICH_URL" ] && echo " Immich 反代: /immich-api -> ${IMMICH_UPSTREAM}"
  echo " 访问地址: http://${HOST_IP}:${ACTIVE_PORT}/"
  echo " 英文版:   http://${HOST_IP}:${ACTIVE_PORT}/en/"
  echo " 更新命令: curl -fsSL https://raw.githubusercontent.com/${REPO}/main/deploy/install.sh | bash -s -- -p ${ACTIVE_PORT}${IMMICH_ARG}"
else
  echo " 更新命令: curl -fsSL https://raw.githubusercontent.com/${REPO}/main/deploy/install.sh | bash"
fi
echo ""

if [ -n "$NGINX_CONF" ] && { [ "$USE_DOCKER" = "1" ] || [ "$SKIP_NGINX" = "0" ]; }; then
  if command -v ufw >/dev/null 2>&1 && run_root ufw status 2>/dev/null | grep -qi 'Status: active'; then
    info "检测到 ufw 已启用，如无法访问请放行端口: sudo ufw allow ${ACTIVE_PORT}/tcp"
  elif command -v firewall-cmd >/dev/null 2>&1 && run_root firewall-cmd --state >/dev/null 2>&1; then
    info "检测到 firewalld 已启用，如无法访问请放行端口: sudo firewall-cmd --permanent --add-port=${ACTIVE_PORT}/tcp && sudo firewall-cmd --reload"
  fi
fi
