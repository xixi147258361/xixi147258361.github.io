# 🎂 Birthday Surprise Site

部署到 GitHub Pages 的静态站点。

## 结构

```
birthday-site/
├── index.html          # 落地页（提示最终链接）
└── pro/                # ⭐ 生日惊喜本体（发给寿星的就是这一层的地址）
    ├── index.html
    ├── app.js
    ├── three.min.js + 特效库×7
    ├── bgm.mp3         # Sylvain Chauveau - Blanc（本地音频，请勿公开仓库设为public时注意版权）
    ├── manifest.json   # 回忆素材清单
    └── memories/       # 44 张照片/视频
```

## 部署步骤（GitHub 网页上传，无需 Git）

1. github.com 右上角 **+ → New repository**
2. Repository name 填：`你的用户名.github.io`（必须完全一致，小写）
3. 选 **Public** → Create repository
4. 点 **adding a file** → choose your file
5. 逐个拖入 `C:\Users\33661\birthday-site\index.html` → Commit
6. 回到仓库首页 → Add file → **Upload files**
   - 把整个 `pro` 文件夹拖进上传区（网页支持整文件夹拖入）
   - ⚠️ 若拖文件夹失败：先在仓库页面 New folder 建 `pro`，进入后再把 pro 里的文件全拖进去；`memories` 同理在 pro 里再建一层
7. 等待上传完成（约26MB），全部 Commit
8. **Settings → Pages → Build from a branch → main /(root) → Save**
9. 等1~2分钟，访问：`https://你的用户名.github.io/pro/` 验证

## 已知注意事项

- 若 `pro/index.html` 打开空白：把该文件第6行的
  `<link rel="icon" href="data:,">`
  删除后重新上传该文件即可（个别浏览器对空data URI报错）。
- 密码页 PIN 在 `app.js` 顶部 `BIRTHDAY_PIN`。
- bgm.mp3 为受版权保护音乐，公开仓库存在DMCA风险，介意可换成自制音频或删掉（程序会自动降级无音乐运行）。
