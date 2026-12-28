# 宫院清扫

React 小游戏，包含两种模式：

- **除尘**：8×10 连连看。物品集中在中间，外围格子留空。相同物品可用不超过三根直线相连消除。限时 45 秒，可暂停。
- **理物**：层叠配对。只有亮起的物品可以点选；上层未被覆盖，且左右至少一侧空出时会亮起。连续点击两个相同亮起图案即可消除。共 120 件。

任意模式若场上没有可消除的物品，会自动刷新。

## 本地运行

```bash
npm install
npm run dev
```

构建预览：

```bash
npm run build
npm run preview
```

## 部署到 GitHub Pages

项目已按 GitHub Pages 准备：

- `vite.config.js` 使用相对路径 `base: './'`
- 提供 `.github/workflows/deploy.yml`，推送到 `main` 或 `master` 后自动构建并发布

启用步骤：

1. 将仓库推送到 GitHub
2. 打开仓库 **Settings → Pages**
3. **Source** 选择 **GitHub Actions**
4. 推送默认分支，等待工作流完成

发布后访问 `https://<用户名>.github.io/<仓库名>/`。

如果只想手动发布，也可执行 `npm run build`，再把 `dist` 目录部署到任意静态托管。
