# 云笺 · 数字设计笔记

云笺是面向数字电路设计的局域网笔记工具。C 服务提供 HTTPS 和 Git 同步，浏览器从本机部署的 www/ 加载界面与渲染库。支持正文、Markdown、Verilog / SystemVerilog 等代码块、WaveDrom 时序图、FIFO、框图、状态机、寄存器表、公式、画板和附件。每本笔记可单独关联一个 Git 仓库。

**主服务停止后，临时笔记和未推送的修改会直接丢失。** 所有浏览器共用一次服务启动期间的缓存。刷新网页、关闭浏览器或单独重启 Git 后台不会清空。重启主服务、崩溃后自动重启或 NAS 重启都会从空白开始。请先确认 Git 显示「已同步」，再升级或重启。

**仅限可信局域网。** 工具没有登录认证。能访问服务的人可以读写全部笔记和使用后台配置的 Git 权限。只开放给可信设备，勿直接映射到公网。HTTPS 保护传输，缓存、附件及远端 Git 内容均为明文。建议用独立低权限账号和私有笔记仓库。

## 运行要求

| 项目 | 要求与建议 |
| --- | --- |
| CPU | 随附二进制适用于 Linux x86-64（amd64）。ARM 需自行编译，未验证 |
| 操作系统 | 已验证飞牛 FNOS，Debian 12 用户环境，Linux 6.18，systemd 252，Git 2.39。下文使用 systemd 用户服务和可用的用户会话 |
| 内存与空间 | 小型笔记建议至少 2 GB 内存、1 GB 可用运行时空间，非实测下限。按笔记、附件和完整 Git 历史增加容量。检查 df -h "$XDG_RUNTIME_DIR"，此目录通常位于 tmpfs，受单独配额限制 |
| 运行依赖 | 静态链接的 C 服务，Git 同步另需 /usr/bin/git、/usr/bin/timeout、OpenSSH 客户端、CA 证书及可用 DNS。预构建网页无需 Node.js |
| 网络 | 固定 IPv4，TCP 10443 提供 HTTPS；10880 仅将首页跳转到 HTTPS。两个端口均需可绑定。Git 需能访问对应远端 |
| 客户端 | 推荐近期 Chrome / Edge，启用 JavaScript、WebAssembly 和浏览器打印。浏览器需信任与所用 IP 匹配的证书 |

## 安装预编译版

以下命令以新的普通 Linux 用户目录为例。已有 ~/yunjian 时请先检查现有安装，不要覆盖笔记或凭据。需要的系统软件可由管理员在 Debian 上安装。

```sh
sudo apt-get install git openssh-client coreutils ca-certificates openssl
git clone https://github.com/ZhenzongGu/yunjian-note.git "$HOME/yunjian"
cd "$HOME/yunjian"
sha256sum -c bin/SHA256SUMS
install -m 0755 bin/yunjian-linux-x86_64 ./yunjian
mkdir -p certs "$HOME/.config/systemd/user"
chmod 700 certs
```

私有工具仓库也可使用已授权的 SSH 地址克隆。将下例 IP 换成 NAS 实际地址。未配置时只监听 127.0.0.1。访问地址、请求来源和证书 IP 必须一致。当前版本不支持直接使用域名或通配监听地址。

```sh
cd "$HOME/yunjian"
IP=192.168.1.50
printf 'YJ_HOST=%s\n' "$IP" > yunjian.env
```

把由可信 CA 签发、SAN 含上述 IP 的 PEM 证书链和对应私钥分别放在 certs/nas.pem、certs/nas.key，私钥需能由服务账号非交互读取。若仅在自有测试网络使用，可在没有现有证书时生成自签证书。

```sh
if [ ! -e certs/nas.key ] && [ ! -e certs/nas.pem ]; then
  (umask 077; openssl req -x509 -newkey rsa:3072 -nodes -days 365 \
    -keyout certs/nas.key -out certs/nas.pem -subj "/CN=$IP" \
    -addext "subjectAltName=IP:$IP")
fi
chmod 600 certs/nas.key
openssl x509 -in certs/nas.pem -noout -fingerprint -sha256
```

使用自签证书时，通过可信渠道核对指纹，只将公有证书导入获授权客户端的信任存储。切勿分发私钥或跳过证书检查。

```sh
install -m 0644 yunjian.service yunjian-git.service "$HOME/.config/systemd/user/"
systemctl --user daemon-reload
systemctl --user enable --now yunjian.service
systemctl --user is-active yunjian.service yunjian-git.service
```

主服务自动拉起后台服务。若要登出后保持运行，由管理员为专用账号启用 loginctl enable-linger。浏览器访问示例地址 https://192.168.1.50:10443/ 。

## 使用

1. **新建**。点击「新建 / 管理」。Git 地址留空会创建临时笔记本。创建时关联或后续绑定时都要求仓库为空，不能预建 README、分支或标签。首次绑定会向 main 写入初始化提交。
2. **编辑**。点击「新建笔记」，从工具栏插入内容。拖动左侧手柄排序，代码与画板可全屏，Esc 退出。每册笔记 JSON 上限 12 MiB，每个附件上限 20 MiB。
3. **保存**。编辑自动写入共享缓存。已关联的笔记本停止编辑约 5 分钟后自动提交并推送，也可在管理界面点「立即同步」。提交或推送失败时检查 NAS 权限、容量和远程变更。失败会重试。不要在多个 NAS 同时向同一仓库写入。
4. **导入**。每次主服务重新启动后选择「Git 导入」，填写原地址，检查 main，核对名称和篇数后确认。校验 .yunjian 标识、仓库地址、笔记格式、附件哈希及重复绑定。空仓库、无笔记、格式错误或校验失败均拒绝导入。只能找回最后一次成功推送的内容。远程 Git 历史保留，网页历史从本轮同步开始积累。
5. **导出**。点击侧栏「整册 PDF」或某本旁的 PDF，浏览器打印窗口中选择「另存为 PDF」。整册按笔记分页，排除回收站，非图片附件仅列文件名。单篇可点「打印 / PDF」。PDF 不可导入。

### 为笔记仓库配置 Git

使用服务账号现有凭据。支持 git@主机:组织/仓库.git 或 https://主机/组织/仓库.git，不在链接里写密码。SSH 首次连接需独立核对主机指纹并配置 known_hosts。后台禁用交互提示，凭据必须在 systemd 用户服务环境可用。可用 git ls-remote 检查读取权限。**工具源码仓库和笔记仓库必须分开**，不要将本仓库填入云笺。

## 可选构建

仅修改后端时在仓库根目录运行以下命令。构建脚本使用 C11、静态 libevent、SQLite、OpenSSL 及系统库，依赖 SQLite JSON 函数。已在 GCC 12 下编译。编译生成 ./yunjian，运行服务前请确保网页资源、证书和环境配置齐全。

```sh
sudo apt-get install build-essential libevent-dev libsqlite3-dev libssl-dev
bash compile.sh
```

仅修改前端或 wave.c 时需重新生成 www/。使用 Node.js 24、npm 和 tar，依赖安装到独立临时目录。

```sh
export YJ_DEPS="$(mktemp -d)"
npm install --prefix "$YJ_DEPS" --ignore-scripts @ictrobot/c2wasm@0.1.0 codemirror@5.65.21 marked@15.0.12 dompurify@3.5.2 katex@0.16.47 json5@2.2.3
(cd "$YJ_DEPS" && npm pack --ignore-scripts wavedrom@3.11.1 mermaid@11.17.2)
NODE_PATH="$YJ_DEPS/node_modules" node web.cjs
```

## 运维

- 查看日志可运行 `journalctl --user -u yunjian -u yunjian-git -n 80`。启动失败请检查 IP、端口、证书、私钥权限和用户会话。
- systemd 在用户运行目录创建 yunjian-cache，自动设置 YJ_CACHE。数据库、Git 工作副本及附件都在其中，无需指定笔记目录。没有定时备份。主服务重启前务必检查所有设备上的同步状态。
- 升级时先确认所有笔记已推送，再停止主服务，更新代码、校验并安装新二进制、更新服务文件并重新启动。不能通过更新工具恢复未推送内容。
- 前端第三方许可见 www/LICENSES.txt，后端依赖许可见 licenses/。仓库不包含 TLS 私钥、凭据、笔记数据库或缓存。

