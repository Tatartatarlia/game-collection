import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { linkSharedNodeModules, sharedDepGames } from './link-game-deps.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outRoot = path.join(root, 'public', 'games')

const viteGames = [
  'clean-game',
  'sweet-sorting',
  'blossom-cultivation',
  'qq-drift-bottle',
  'monopoly',
  'alchemy-match',
  'cake-game',
  'palace-dance',
  'wuziqi',
  'flip-bottle',
  'milktea',
  'dada-rogue',
  'hanoi',
  'nectar-pour',
  'dada-drink',
  'ice-crystal',
  'chick-park',
  'ridge-dragon',
  'slice-knife',
  'absurd-sword',
  'blind-box',
  'heque',
  'glaze-flow',
]

const backButton = `
<a data-collection-back href="../../" style="position:fixed;left:8px;bottom:8px;z-index:2147483646;display:inline-flex;align-items:center;padding:6px 10px;border-radius:999px;background:rgba(20,38,44,.78);color:#f4efe4;font:600 12px/1 'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;text-decoration:none;box-shadow:0 6px 14px rgba(0,0,0,.24);">返回合辑</a>
`

function run(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: true,
    env: process.env,
  })
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed in ${cwd}`)
  }
}

function rewriteRootUrls(html) {
  return html.replace(/\b(href|src)=["']\/(?!\/)/g, '$1="./')
}

function prepareHtml(file) {
  let html = fs.readFileSync(file, 'utf8')
  html = rewriteRootUrls(html)
  const ownBackButton = file.includes(`${path.sep}ice-crystal${path.sep}`) || file.includes(`${path.sep}chick-park${path.sep}`) || file.includes(`${path.sep}ridge-dragon${path.sep}`) || file.includes(`${path.sep}slice-knife${path.sep}`) || file.includes(`${path.sep}absurd-sword${path.sep}`) || file.includes(`${path.sep}blind-box${path.sep}`) || file.includes(`${path.sep}heque${path.sep}`) || file.includes(`${path.sep}glaze-flow${path.sep}`)
  if (!html.includes('data-collection-back') && !ownBackButton) {
    html = html.replace(/<\/body>/i, `${backButton}</body>`)
  }
  fs.writeFileSync(file, html)
}

function walkHtml(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walkHtml(full)
    else if (entry.name.endsWith('.html')) prepareHtml(full)
  }
}

fs.rmSync(outRoot, { recursive: true, force: true })
fs.mkdirSync(outRoot, { recursive: true })

for (const id of viteGames) {
  const cwd = path.join(root, 'games', id)
  const outDir = path.join(outRoot, id)
  if (sharedDepGames.includes(id)) {
    console.log(`\n[${id}] link shared node_modules`)
    linkSharedNodeModules(id)
  } else if (!fs.existsSync(path.join(cwd, 'node_modules'))) {
    const installer = fs.existsSync(path.join(cwd, 'package-lock.json')) ? 'ci' : 'install'
    console.log(`\n[${id}] npm ${installer}`)
    run('npm', [installer], cwd)
  }
  console.log(`\n[${id}] build`)
  run(
    'npm',
    ['run', 'build', '--', '--base', './', '--outDir', outDir, '--emptyOutDir'],
    cwd,
  )
  if (!fs.existsSync(path.join(outDir, 'index.html'))) {
    throw new Error(`${id} build did not produce index.html`)
  }
  walkHtml(outDir)
}

const honeySrc = path.join(root, 'games', 'osmanthus-honey', 'index.html')
const honeyOut = path.join(outRoot, 'osmanthus-honey')
fs.mkdirSync(honeyOut, { recursive: true })
fs.copyFileSync(honeySrc, path.join(honeyOut, 'index.html'))
prepareHtml(path.join(honeyOut, 'index.html'))

// 自带返回按钮的单文件游戏
for (const id of ['pillow-fight', 'gift-pack', 'item-pop', 'pin-dou']) {
  const outDir = path.join(outRoot, id)
  fs.mkdirSync(outDir, { recursive: true })
  fs.copyFileSync(path.join(root, 'games', id, 'index.html'), path.join(outDir, 'index.html'))
}

console.log('\nAll games built into public/games')
