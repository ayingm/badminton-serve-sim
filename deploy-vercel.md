# 部署到 Vercel（永久免费公网访问）

这个项目是纯静态前端（HTML + CSS + JS），可以直接部署到 Vercel、Netlify、Cloudflare Pages 等免费平台，获得永久在线的公网地址。

## 推荐方案：Vercel（最简单）

### 步骤 1：安装 Vercel CLI

需要有 Node.js（https://nodejs.org 下载安装 LTS 版）。

```bash
npm install -g vercel
```

### 步骤 2：登录 Vercel

```bash
vercel login
```

按提示用浏览器或邮箱登录，注册也是免费的。

### 步骤 3：部署项目

在项目目录下执行：

```bash
cd "C:\Users\17326\Desktop\发球仿真程序"
vercel --prod
```

第一次运行会问你几个问题：
- Set up and deploy? → **Y**
- Which scope? → 选你的用户名
- Link to existing project? → **N**（创建新项目）
- What's your project name? → 随便取，比如 `badminton-serve-sim`
- In which directory is your code located? → 直接回车（当前目录）

等待几秒后，会返回一个类似 `https://badminton-serve-sim.vercel.app` 的地址，全世界都能访问。

### 后续更新

修改代码后，再次执行 `vercel --prod` 即可自动更新。

---

## 备选方案：Cloudflare Pages

1. 注册 Cloudflare 账号（免费）
2. 进入 Cloudflare Dashboard → Pages
3. 上传文件夹 → 选择本项目文件夹
4. 等待构建完成，获得 `xxx.pages.dev` 地址

---

## 备选方案：GitHub Pages

1. 在 GitHub 新建一个仓库，上传这三个文件
2. 仓库 Settings → Pages → Source 选择 main 分支
3. 获得 `https://你的用户名.github.io/仓库名/` 地址
