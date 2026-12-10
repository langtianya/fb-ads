# 项目交接入口

<!-- status: current; reviewed: 2026-10-13; scope: repository -->

用途：让接手维护的人快速定位当前实现和验证方式。

1. 阅读 [AGENTS.md](AGENTS.md)，了解修改约束。
2. 阅读 [开发入门](docs/开发者快速入门.md)，定位代码入口。
3. 阅读 [用户手册](docs/用户使用文档.md) 和 [设计规范](docs/DESIGN.md)，核对业务行为。
4. 按 [测试指南](docs/测试指南.md) 验证改动。
5. 排障从 [.memory](.memory/README.md) 索引进入；历史记录不能代替本次核验。

版本以 package.json 为准，改动以 git status 为准。当前工作区不等于已发布版本，仓库 Worker 也不等于线上部署。

已知边界与待验证事项统一见 [API 指南](docs/Meta广告复制API使用指南.md) 和 [授权文档](docs/META_ACCESS_TOKEN_GUIDE.md)。本页不保存提交号、测试数量和上线状态快照。
