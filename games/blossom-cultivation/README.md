# 培育雪莲花

一款在雪池中培育雪莲的 React 小游戏。点击空水池放置花朵，同一直线上连续 3 朵及以上花瓣同色即可收获。花苞颜色与花瓣不同时，收获后会在原位长出同色新花。

本仓库已按静态站点准备，可直接部署到 GitHub Pages。

## 游戏规则

- 花色共七种：红、黄、粉、绿、浅蓝、深蓝、紫。花朵供应无限。
- 放置花朵时，界面会预告接下来的 4 朵花。
- 水池按列竖直对齐、左右轴对称，共 37 格。同一直线上（横向及竖向）连续相同花瓣颜色达到 3 朵及以上时收获。花瓣与花苞同色时，仍按花瓣颜色判定。
- 收获以外层花瓣颜色为准。若花苞与花瓣颜色不同，花瓣脱落后花苞长成新花，且新花的花苞与花瓣同色。一朵花最终最多变成两朵。
- 若花苞与花瓣颜色相同，收获后不会留下新花。
- 每放置一朵花记 1 次行动，获得 10 培育度；每收获一朵雪莲额外获得 5 培育度，连锁收获同样计数。
- 水池放满或主动结束本局时结算，并分别记录历史最高行动次数与历史最高培育度。当前对局进度和历史记录都保存在浏览器本地，刷新页面后仍会保留。

## 本地运行

需要 Node.js 20 或更高版本。

```bash
npm install
npm run dev
```

浏览器打开终端里给出的本地地址即可。生产构建与预览：

```bash
npm run build
npm run preview
```

规则自检：

```bash
npm test
```

## 部署到 GitHub Pages

1. 将本项目推送到 GitHub 仓库。
2. 打开仓库 **Settings → Pages**。
3. 在 **Build and deployment** 中把 Source 设为 **GitHub Actions**。
4. 推送到 `main` 分支后，工作流 `.github/workflows/deploy-pages.yml` 会自动构建并发布。

项目使用相对路径 `base: './'`，因此既可以部署在 `https://<用户名>.github.io/<仓库名>/`，也可以部署在用户主页根路径。`public/.nojekyll` 用于避免 GitHub Pages 忽略下划线文件，`public/404.html` 会把未知路径送回游戏首页。

如果不用 Actions，也可以本地执行 `npm run build`，再把 `dist` 目录发布到 `gh-pages` 分支。

## 目录说明

- `src/game/`：棋盘、收获、计分、本地纪录与对局进度
- `src/components/`：雪莲与界面装饰
- `src/App.tsx`：对局流程、结算与玩法说明
- `.github/workflows/deploy-pages.yml`：GitHub Pages 自动部署
