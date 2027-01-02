# 小游戏合辑

把多款小游戏收在同一个站点里。打开主页后可以选择任意一款开始。

## 包含的游戏

- 宫院清扫
- 货架三消
- 培育雪莲花
- 漂流瓶
- 大富翁
- 药材连消
- 烤蛋糕小店
- 宫廷舞会
- 和达达利亚一起下棋
- 翻转水瓶
- 奶茶店大作战
- 酿桂花蜜
- 达达利亚的行囊
- 汉诺塔
- 甘露调饮
- 与达达利亚一起喝饮料
- 冰晶消除
- 小黄鸡乐园
- 嵴锋龙试炼
- 解压切一刀
- 枕头大战
- 打包礼物
- 物品碰碰碰
- 拼了个豆
- 长到离谱的剑
- 拆盲盒
- 合雀牌
- 釉色流转

漂流瓶的角色回复依赖本地开发服务器上的转发接口。发布到 GitHub Pages 后，页面和本地存档仍可打开，但无法完成需要接口的回复。

## 本地运行

```bash
npm install
npm run link:games
npm run build:games
npm run dev
```

汉诺塔、甘露调饮、与达达利亚一起喝饮料、冰晶消除、小黄鸡乐园、嵴锋龙试炼、解压切一刀、长到离谱的剑、拆盲盒、合雀牌、釉色流转与合辑共用同一套 React / Vite 依赖。`npm run link:games` 会把这十一款的 `node_modules` 联到合辑根目录；`npm run build:games` 也会自动完成这一步。

开发时先构建各游戏，主页才能打开对应页面。

完整构建并预览：

```bash
npm run build
npm run preview
```

## 部署到 GitHub Pages

1. 把本仓库推送到 GitHub
2. 打开仓库 Settings → Pages
3. Source 选择 GitHub Actions
4. 推送到 `main` 后等待工作流完成

发布地址形如 `https://<用户名>.github.io/game-collection/`。
