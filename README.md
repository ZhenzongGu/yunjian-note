# 云笺 · 数字设计笔记

云笺是面向数字电路设计的局域网笔记工具。C 服务提供 HTTPS 和 Git 同步，浏览器从本机部署的 www/ 加载界面与渲染库。支持正文、Markdown、Verilog / SystemVerilog 等代码块、WaveDrom 时序图、FIFO、框图、状态机、寄存器表、公式、画板和附件。每本笔记关联一个 Git 仓库。v1.1.0 起支持 SHA-1 和 SHA-256，建议使用 Git 2.39 或更新版本。新建时填写可写空仓库，导入时填写已有云笺 main 分支的仓库。无需手动选择对象格式。

**主服务停止后，未推送的修改会直接丢失。** 所有浏览器共用一次服务启动期间的缓存。刷新网页、关闭浏览器或单独重启 Git 后台不会清空。重启主服务、崩溃后自动重启或 NAS 重启都会从空白开始。请先确认 Git 显示「已同步」，再升级或重启。

**仅限可信局域网。** 工具没有登录认证。能访问服务的人可以读写全部笔记和使用后台配置的 Git 权限。只开放给可信设备，勿直接映射到公网。HTTPS 保护传输，缓存、附件及远端 Git 内容均为明文。建议用独立低权限账号和私有笔记仓库。

## 笔记兼容性

云笺 v1.0.0 引入独立的笔记和组件格式版本。使用 ./yunjian --version 查看工具版本。已有的无清单云笺仓库会在缓存中转换。请核对笔记内容，手动选择「确认升级并提交」。升级成功前定时提交暂停，重启服务会丢弃尚未推送的修改。遇到新版本、未知组件或损坏清单时停止导入，不改写原仓库。

维护者请阅读 [兼容路线和回退方法](COMPATIBILITY.md) 及 [Codex 维护约定](AGENTS.md)。构建完成后在 Linux x86-64 仓库根目录运行 bash check-release.sh，自动校验版本、校验值和历史格式。需安装构建依赖、Node.js、Python 3、Git、OpenSSL，并确保回环地址 127.0.0.2 的 19443 和 18080 端口空闲。测试使用一次性本地 CA、临时目录和本地裸仓库，不访问真实笔记。

## 运行要求

| 项目 | 要求与建议 |
| --- | --- |
| CPU | 随附二进制适用于 Linux x86-64（amd64）。ARM 需自行编译，未验证 |
| 操作系统 | 已验证飞牛 FNOS，Debian 12 用户环境，Linux 6.18，systemd 252，Git 2.39。下文使用 systemd 用户服务和可用的用户会话 |
| 内存与空间 | 小型笔记建议至少 2 GB 内存、1 GB 可用运行时空间，非实测下限。按笔记、附件和完整 Git 历史增加容量。检查 df -h "$XDG_RUNTIME_DIR"，此目录通常位于 tmpfs，受单独配额限制 |
| 运行依赖 | 静态链接的 C 服务，Git 同步另需 /usr/bin/git、/usr/bin/timeout、OpenSSH 客户端、CA 证书及可用 DNS。预构建网页无需 Node.js |
| 网络 | 固定 IPv4，TCP 10443 提供 HTTPS；10880 仅将首页跳转到 HTTPS。端口均可配置，HTTP 跳转可关闭。Git 需能访问对应远端 |
| 客户端 | 推荐近期 Chrome / Edge，启用 JavaScript、WebAssembly 和浏览器打印。浏览器需信任与所用 IP 匹配的证书 |

## 安装预编译版

以下命令以新的普通 Linux 用户目录为例。已有 ~/yunjian 时请先检查现有安装，不要覆盖笔记或凭据。需要的系统软件可由管理员在 Debian 上安装。

```sh
sudo apt-get install git openssh-client coreutils ca-certificates openssl
git clone https://github.com/ZhenzongGu/yunjian-note.git "$HOME/yunjian"
cd "$HOME/yunjian"
sha256sum -c bin/SHA256SUMS
mkdir -p certs
```

### 复制证书后启动

将受信任 CA 签发的服务器证书链放到 `~/yunjian/certs/nas.pem`（PEM，服务器证书在前，后接中间证书），对应的无口令 PEM 私钥放到 `~/yunjian/certs/nas.key`。系统及浏览器都需信任签发 CA。不接受自签服务器证书。证书与配置不会进入 Git 或临时缓存。

在 ~/yunjian 下执行，替换示例 IP 和域名。域名必须解析到 NAS，且与证书 SAN 匹配。

```sh
./yj.sh start 192.168.1.50 notes.example.com
```

浏览器打开 https://notes.example.com:10443/ 。证书包含对应 IP SAN 时也可省略域名，运行 `./yj.sh start 192.168.1.50`。首次启动会安装用户服务并记住配置，以后只需 `./yj.sh start`。不传地址且无配置时仅监听 127.0.0.1。

### 指定缓存分区

工具仅支持用空 Git 仓库新建，或从已有云笺仓库导入。Git 是长期存储。所有设备共用本轮缓存。将已挂载的本地分区下可写目录作为缓存父目录，例如：

```sh
mkdir -p /mnt/data/yunjian-cache
./yj.sh start 192.168.1.50 notes.example.com --cache-dir /mnt/data/yunjian-cache
# 已运行时先确认所有笔记已推送，再切换目录
./yj.sh restart --cache-dir /mnt/data/yunjian-cache
```

配置保存为 yunjian.env 中的 YJ_CACHE_DIR。使用不含空格的绝对路径，支持字母、数字、下划线、点、斜杠和连字符。确保分区已挂载、目录存在且服务账号可写，建议使用独立私有目录。删除该配置行并重启可恢复默认运行时目录。每次启动创建随机私有子目录，保存数据库、附件和 Git 工作区。停止时只清理本次服务创建的子目录。断电或异常卸载可能留下旧目录，不会自动恢复。切换目录不会迁移旧数据。

### 自定义端口

首次启动示例为 `./yj.sh start 192.168.1.50 notes.example.com --https-port 19443 --http-port 18080`，浏览器访问 https://notes.example.com:19443/ 。之后可只改端口，IP 和域名保持不变。

- 预检配置（不保存）用 `./yj.sh check --https-port 19443 --http-port 0`。
- 确认 Git 已同步后，用 `./yj.sh restart --https-port 19443 --http-port 0` 保存并重启。重启清空缓存。
- yunjian.env 中 YJ_HTTPS_PORT 默认 10443，YJ_HTTP_PORT 默认 10880。端口为 1–65535，不能重复。HTTP 设 0 可关闭跳转。低端口可能需要额外系统权限。预检不检查端口占用，请确保新端口空闲并调整防火墙。

| 命令 | 作用 |
| --- | --- |
| `./yj.sh check` | 检查程序校验值、证书链、有效期、地址和私钥 |
| `./yj.sh start` | 启动网页和 Git 后台 |
| `./yj.sh restart` | 重新检查并重启，清空缓存。可附新 IP 和域名 |
| `./yj.sh stop` | 停止并清空缓存 |
| `./yj.sh status` | 查看两个服务状态 |
| `./yj.sh logs` | 最近 100 行日志（yunjian.log） |
| `./yj.sh logs -f` | 持续查看日志，Ctrl+C 退出查看 |
| `./yj.sh enable` / `./yj.sh disable` | 首次启动后启用或关闭用户服务自启动 |

需要 Bash、sha256sum 和 systemd 用户会话。若要登出后保持运行，由管理员为专用账号启用 loginctl enable-linger。替换证书后执行 check，再确认笔记均已推送，最后 restart。配置保存在 yunjian.env。仅使用小写域名。服务无登录认证，域名访问也应限制在可信网络。

## 使用

1. **新建**。点击「新建 / 管理」。必须填写 Git 地址。新建时要求仓库为空，不能预建 README、分支或标签。首次绑定会向 main 写入初始化提交，并同步一篇空白笔记，便于重新导入。
2. **编辑**。点击「新建笔记」，从工具栏插入内容。拖动左侧手柄排序，代码与画板可全屏，Esc 退出。每册笔记 JSON 上限 12 MiB，每个附件上限 20 MiB。
3. **保存**。编辑自动写入共享缓存。点击顶部「提交并推送」可填写说明并提交本册所有页面已保存的内容。默认每天 23:00 自动检查一次。提交或推送失败时检查 NAS 权限、容量和远程变更。失败会重试。不要在多个 NAS 同时向同一仓库写入。
4. **导入**。每次主服务重新启动后选择「Git 导入」，填写原地址，检查 main，核对名称和篇数后确认。校验 .yunjian 标识、仓库地址、笔记格式、附件哈希及重复绑定。空仓库、无笔记、格式错误或校验失败均拒绝导入。只能找回最后一次成功推送的内容。远程 Git 历史保留，网页历史从本轮同步开始积累。
5. **导出**。点击侧栏「整册 PDF」或某本旁的 PDF，浏览器打印窗口中选择「另存为 PDF」。整册按笔记分页，排除回收站，非图片附件仅列文件名。单篇可点「打印 / PDF」。PDF 不可导入。

### 每本笔记的 Git 认证

新建或导入时选择认证方式。每次重启后需要重新导入。

- NAS 环境（默认）沿用服务账号的 SSH 密钥或 HTTPS 凭据。保留原来的 git@host:team/repo.git 用法。
- HTTPS + Token 使用 https://host/team/repo.git，填写用户名和仓库专用访问令牌。创建与推送需要写权限。检查能通过只表示可以读取。使用此模式时不读取 NAS 用户的 Git 全局配置，使用系统可信 CA。不要把令牌写进 URL。仅在已验证的可信 HTTPS 连接上输入令牌。TLS 终止代理可读取请求头，反向代理不要记录 X-YJ-User 和 X-YJ-Token。
- HTTPS 匿名只读仅供导入公开笔记，可浏览和导出 PDF。后台拒绝保存、上传和提交。

所有页面仍共用缓存，无用户权限隔离。能打开云笺的人都能查看已导入笔记，并使用已关联的写权限。只在受信任的单用户环境使用。令牌在主进程内存中留到主服务停止，关闭网页不会撤销。Git 通过同一 Linux 账号的本地套接字按需读取，同账号进程、管理员及可读取进程内存的工具必须可信。主服务重启前务必同步，令牌到期需重新授权后再导入。请勿在未同步时重启。

### Git 提交策略

在 yunjian.env 中配置以下两项，时间使用 NAS 本地 24 小时制。修改后执行 ./yj.sh check，再执行 systemctl --user restart yunjian-git，仅重启后台即可保留缓存。

```ini
YJ_GIT_AUTO_COMMIT=true
YJ_GIT_COMMIT_TIME=23:00
```

改成 false 可关闭定时提交。新建仓库的首次初始化和同步仍立即执行。每个自然日最多自动检查一次，手动提交不限次数。没有变化时不创建提交。后台按笔记本排队，正在处理或等待重试的任务不会重复排队；失败每 5 分钟重试原快照，后续修改需要另行提交。主服务重启会丢弃未推送修改及队列，停止前务必确认已同步。

### 多页面协作

不同页面可同时编辑同一篇笔记中的不同组件。蓝色轮廓表示本页正在编辑，其他页面占用的组件显示只读。整块代码、表格、时序图和画板分别作为独立组件。网页通过与 HTTPS 同端口的 WSS /ws 接收组件锁、笔记变更及 Git 状态通知，笔记正文仍由 HTTPS 读写。空闲时约 15 秒一次心跳，连接失败后自动重连，期间回退为 HTTPS 轮询。使用反向代理时需支持 WebSocket Upgrade 并保留 Host 和 Origin。前台页面收到通知后按需加载，保留未改动组件的编辑器。切换组件或离开页面释放锁，空闲约 25 秒停止占用；断线后锁在最后一次续租 30 秒后失效。极短时间内抢写同一组件或断线后内容冲突时，冲突内容保留为另一篇副本。保存仍以整册为单位，使用修订校验和组件级合并。标题和目录使用冲突检测，不占用组件锁。编辑锁仅用于协作，不提供身份认证。

### 为笔记仓库配置 Git

使用服务账号现有凭据。支持 git@主机:组织/仓库.git 或 https://主机/组织/仓库.git，不在链接里写密码。SSH 首次连接需独立核对主机指纹并配置 known_hosts。后台禁用交互提示，凭据必须在 systemd 用户服务环境可用。可用 git ls-remote 检查读取权限。**工具源码仓库和笔记仓库必须分开**，不要将本仓库填入云笺。

## 可选构建

仅修改后端时在仓库根目录运行以下命令。构建脚本使用 C11、静态 Wslay、libevent、SQLite、OpenSSL 及系统库，依赖 SQLite JSON 函数。已在 GCC 12 下编译。编译生成 ./yunjian，运行服务前请确保网页资源、证书和环境配置齐全。

```sh
sudo apt-get install build-essential libevent-dev libsqlite3-dev libssl-dev libwslay-dev
# 若发行版只有动态 libwslay，启用 Debian deb-src 后从源码编译静态对象
if [ ! -f "$(gcc -print-file-name=libwslay.a)" ]; then
  mkdir -p "deps/usr/lib/$(gcc -print-multiarch)"
  out="$PWD/deps/usr/lib/$(gcc -print-multiarch)/wslay.o"
  (cd "$(mktemp -d)" && apt-get source wslay && cd wslay-*/ && \
    gcc -O2 -DHAVE_ARPA_INET_H -DHAVE_NETINET_IN_H -Ilib -c lib/wslay*.c && \
    gcc -r -nostdlib wslay*.o -o "$out")
fi
bash compile.sh
mv yunjian bin/yunjian-linux-x86_64
sha256sum bin/yunjian-linux-x86_64 > bin/SHA256SUMS
```

仅修改前端或 wave.c 时需重新生成 www/。使用 Node.js 24、npm 和 tar，依赖安装到独立临时目录。

```sh
export YJ_DEPS="$(mktemp -d)"
npm install --prefix "$YJ_DEPS" --ignore-scripts @ictrobot/c2wasm@0.1.0 codemirror@5.65.21 marked@15.0.12 dompurify@3.5.2 katex@0.16.47 json5@2.2.3
(cd "$YJ_DEPS" && npm pack --ignore-scripts wavedrom@3.11.1 mermaid@11.17.2)
NODE_PATH="$YJ_DEPS/node_modules" node web.cjs
```

## 运维

- 查看日志可运行 `./yj.sh logs`。启动失败请检查 IP、端口、证书、私钥权限和用户会话。
- systemd 在用户运行目录创建 yunjian-cache，自动设置 YJ_CACHE。默认在该目录中缓存，可通过 --cache-dir 指定其他分区。没有定时备份。主服务重启前务必检查所有设备上的同步状态。
- 升级时先确认所有笔记已推送，再停止主服务，更新代码、校验并安装新二进制、更新服务文件并重新启动。不能通过更新工具恢复未推送内容。
- 前端第三方许可见 www/LICENSES.txt，后端依赖许可见 licenses/。仓库不包含 TLS 私钥、凭据、笔记数据库或缓存。

