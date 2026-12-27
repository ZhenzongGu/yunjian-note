#!/usr/bin/env bash
set -euo pipefail
umask 077
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
ctl(){ systemctl --user "$@"; }
units=(yunjian.service yunjian-git.service)
die(){ echo "$*" >&2; exit 1; }
cache_root(){
  local root=${YJ_CACHE_DIR:-${RUNTIME_DIRECTORY:-${XDG_RUNTIME_DIR:?}}}
  [[ "$root" =~ ^/[[:alnum:]_./-]+$ && -d "$root" && -w "$root" && -x "$root" ]] || die "缓存父目录不存在或不可写: $root"
  realpath -e -- "$root"
}
cache_init(){
  local base dir
  base=$(cache_root)
  dir=$(mktemp -d "$base/.yunjian-XXXXXXXXXXXX")
  printf '%s\n' "${INVOCATION_ID:?}" > "$dir/.owner"
  ln -sT -- "$dir" "${RUNTIME_DIRECTORY:?}/current"
}
cache_clean(){
  local link="${RUNTIME_DIRECTORY:?}/current" dir
  [[ -L "$link" ]] || return 0
  dir=$(readlink -- "$link")
  [[ "$dir" =~ ^/.*/\.yunjian-[a-zA-Z0-9]{12}$ && ! -L "$dir" && -O "$dir" && -f "$dir/.owner" && ! -L "$dir/.owner" ]] || die '跳过无法识别的缓存'
  [[ $(cat "$dir/.owner") == "${INVOCATION_ID:?}" ]] || die '缓存归属不符'
  unlink "$link"
  rm -rf --one-file-system -- "$dir"
}
check(){
  mkdir -p certs
  [[ -s certs/nas.pem && -s certs/nas.key ]] || die '请放入 certs/nas.pem（完整证书链）和 certs/nas.key（对应私钥）'
  chmod 600 certs/nas.key
  unset YJ_GIT_AUTO_COMMIT YJ_GIT_COMMIT_TIME YJ_CACHE_DIR YJ_HOST YJ_NAME YJ_HTTPS_PORT YJ_HTTP_PORT
  if [[ -f yunjian.env ]]; then
    while IFS= read -r line || [[ -n "$line" ]]; do
      [[ -z "$line" || "$line" == \#* ]] && continue
      [[ "$line" =~ ^YJ_GIT_AUTO_COMMIT=(true|false)$ || "$line" =~ ^YJ_GIT_COMMIT_TIME=[0-9]{2}:[0-9]{2}$ || "$line" =~ ^YJ_CACHE_DIR=/[[:alnum:]_./-]+$ || "$line" =~ ^YJ_(HOST|NAME|HTTPS_PORT|HTTP_PORT)=[a-z0-9.-]+$ ]] || die 'yunjian.env 配置项无效'
      export "$line"
    done < yunjian.env
  fi
  if (( $# )) && [[ $1 != --* ]]; then
    [[ $1 =~ ^[0-9.]+$ ]] || die '请指定 IPv4'
    export YJ_HOST="$1" YJ_NAME=""
    shift
    if (( $# )) && [[ $1 != --* ]]; then
      [[ $1 =~ ^[a-z0-9.-]+$ ]] || die '请使用小写域名'
      export YJ_NAME="$1"
      shift
    fi
  fi
  while (( $# )); do
    if [[ $1 == --cache-dir ]]; then
      [[ -n ${2:-} ]] || die "请指定缓存目录"
      export YJ_CACHE_DIR="$2"
      shift 2
      continue
    fi
    [[ ${2:-} =~ ^[0-9]{1,5}$ ]] || die '请指定数字端口'
    case "$1" in
      --https-port) export YJ_HTTPS_PORT="$2" ;;
      --http-port) export YJ_HTTP_PORT="$2" ;;
      *) die "未知选项 $1" ;;
    esac
    shift 2
  done
  cache_root
  sha256sum -c bin/SHA256SUMS
  bin/yunjian-linux-x86_64 check </dev/null
}
case "${1:-help}" in
  cache-init) cache_init ;;
  cache-clean) cache_clean ;;
  check) shift; check "$@" ;;
  start|restart)
    [[ "$PWD" == "$HOME/yunjian" ]] || die '请将工具安装在 ~/yunjian'
    if [[ "$1" == start ]] && ctl is-active --quiet yunjian.service; then
      echo '云笺已启动，如需应用配置请使用 restart'; exit 0
    fi
    action=$1; shift
    check "$@"
    if [[ -n "${1:-}" ]]; then
      {
        if [[ -n ${YJ_CACHE_DIR:-} ]]; then echo "YJ_CACHE_DIR=$YJ_CACHE_DIR"; fi
        echo "YJ_GIT_AUTO_COMMIT=${YJ_GIT_AUTO_COMMIT:-true}"
        echo "YJ_GIT_COMMIT_TIME=${YJ_GIT_COMMIT_TIME:-23:00}"
        echo "YJ_HOST=${YJ_HOST:-127.0.0.1}"
        if [[ -n ${YJ_NAME:-} ]]; then echo "YJ_NAME=$YJ_NAME"; fi
        echo "YJ_HTTPS_PORT=${YJ_HTTPS_PORT:-10443}"
        echo "YJ_HTTP_PORT=${YJ_HTTP_PORT:-10880}"
      } > yunjian.env.new
      mv yunjian.env.new yunjian.env
    fi
    install -m 755 bin/yunjian-linux-x86_64 yunjian.new
    mv yunjian.new yunjian
    mkdir -p "$HOME/.config/systemd/user"
    for unit in "${units[@]}"; do
      dest="$HOME/.config/systemd/user/$unit"
      [[ "$unit" -ef "$dest" ]] || install -m 644 "$unit" "$dest"
    done
    touch yunjian.log
    chmod 600 yunjian.log
    echo "$(date -Is) $action" >> yunjian.log
    ctl daemon-reload
    ctl "$action" yunjian.service
    sleep 1
    for unit in "${units[@]}"; do ctl is-active --quiet "$unit" || die '启动失败，请运行 ./yj.sh logs'; done
    echo '云笺已启动' ;;
  stop) ctl stop "${units[@]}"; echo "$(date -Is) stop" >> yunjian.log ;;
  status) ctl --no-pager status "${units[@]}" ;;
  log|logs) shift; tail -n 100 "$@" -- yunjian.log ;;
  enable|disable) ctl "$1" yunjian.service ;;
  *) echo '用法 ./yj.sh {start|restart|check} [NAS_IP [域名]] [--https-port 10443] [--http-port 10880] [--cache-dir /path] 或 ./yj.sh {stop|status|logs [-f]|enable|disable}' ;;
esac
