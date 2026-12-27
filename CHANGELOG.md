# 云笺变更日志

本文件记录工具发布。版本判断见 [AGENTS.md](AGENTS.md)，笔记迁移与回退见 [COMPATIBILITY.md](COMPATIBILITY.md)。

## 未发布

## [v1.2.0](https://github.com/ZhenzongGu/yunjian-note/releases/tag/v1.2.0) · 2026-12-27

- 新增每本笔记独立的 HTTPS 用户名与 Token 认证、公开笔记匿名只读导入。
- 保留共享缓存与 NAS 环境认证。同一仓库可在 SSH 与 HTTPS 之间切换。

## [v1.1.0](https://github.com/ZhenzongGu/yunjian-note/releases/tag/v1.1.0) · 2026-12-27

- 新增对 SHA-256 Git 仓库的新建、预览、导入和同步支持，保留 SHA-1 支持。笔记格式保持 V1。
- 区分 Git 对象格式初始化失败和首次推送失败。

- 维护：明确 Codex 判断版本、维护变更日志、执行回归测试及发布标签的流程。

## [v1.0.0](https://github.com/ZhenzongGu/yunjian-note/releases/tag/v1.0.0) · 2026-12-27

### 新增

- 笔记仓库使用 manifest.json 声明数据格式和最低读取版本。各类组件独立记录格式版本。
- 增加历史笔记样例、兼容性回归测试和发布检查脚本。

### 兼容性与迁移

- 支持读取有云笺标识、没有清单的 V0 仓库。先在缓存中转换，确认升级并成功推送后恢复自动提交。重启前请确认修改已推送。
- 遇到损坏清单、未知组件或不支持的版本时停止导入，保留远端原件。升级前的内容可从 Git 历史找回。
