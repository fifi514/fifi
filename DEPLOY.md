# 像素甜心状态屋 · 部署指南

零依赖 Node.js 应用：**无需 npm install、无需构建**，只要 Node ≥ 18 即可运行。
本文提供三种部署方式，按你的条件任选其一。

| 方案 | 适合谁 | 数据持久化 | 成本 |
| --- | --- | --- | --- |
| 一、Render 托管 | 不想买服务器、想 5 分钟上线 | 免费版临时存储，重启可能丢数据 | 免费起步 |
| 二、云服务器 + Docker | 想要稳定、数据不丢、完全可控 | 数据卷持久化 | 服务器费用 |
| 三、云服务器 + 裸 Node | 服务器不装 Docker | 本地磁盘持久化 | 服务器费用 |

---

## 0. 环境变量说明（三种方案通用）

| 变量 | 必填 | 默认值 | 作用 |
| --- | --- | --- | --- |
| `PORT` | 否 | `3000` | 服务监听端口，托管平台通常自动注入 |
| `DATA_DIR` | 否 | 项目内 `data/` | 数据文件目录，挂载持久化磁盘时指向磁盘路径 |
| `OWNER_TOKEN` | 否 | 首次启动随机生成 | 主人令牌；**建议显式设置**，便于自己掌握 |

数据全部保存在 `DATA_DIR/store.json` 一个文件里（状态 + 留言），备份只需复制该文件。

---

## 方案一：Render 免费部署（最快，免服务器）

### 1. 把代码放到 GitHub
- 在 GitHub 新建一个仓库（可建 Private 私有仓库）
- 把本项目所有文件推上去（仓库根目录需能直接看到 `server.js` 和 `render.yaml`）

### 2. 在 Render 创建服务
1. 打开 https://dashboard.render.com ，用 GitHub 账号登录
2. 点击 **New + → Blueprint**
3. 选择刚才的仓库，Render 会自动识别根目录的 `render.yaml`
4. 弹出环境变量填写时，给 `OWNER_TOKEN` 填一个只有你知道的字符串（例如 `mysweetie_2026`），`DATA_DIR` 留空
5. 点击 **Apply / Deploy**，等待 1–2 分钟

### 3. 访问
- 部署成功后得到 `https://你的服务名.onrender.com`，任何人可直接打开
- 点页面右上角「主人解锁」，输入你设置的 `OWNER_TOKEN` 即可编辑

### 注意事项（免费版）
- 免费实例 15 分钟无访问会休眠，下次首次打开需等待约 30–50 秒冷启动
- 免费版文件系统是**临时的**，重新部署/重启后 `store.json` 可能被重置
- 如需持久化：在服务的 **Disks** 中挂载一块磁盘（Mount Path 填 `/var/data`），
  并在环境变量里加 `DATA_DIR=/var/data`（磁盘为付费功能）

---

## 方案二：云服务器 + Docker（推荐，数据持久）

适用：阿里云 / 腾讯云 / AWS / DigitalOcean 等任意一台 Linux 服务器（以 Ubuntu 为例）。

### 1. 安装 Docker（如已安装可跳过）
```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker
```

### 2. 上传项目到服务器
本地电脑执行（把 `服务器用户@IP` 换成实际值）：
```bash
scp -r pixel-sweetie 用户名@服务器IP:/opt/pixel-sweetie
```
或直接在服务器上 `git clone` 你的仓库。

### 3. 设置主人令牌并启动
```bash
cd /opt/pixel-sweetie
# 编辑 docker-compose.yml，把 OWNER_TOKEN 改成你的私密令牌
vi docker-compose.yml
# 构建并后台启动
docker compose up -d --build
# 查看启动日志，确认令牌与端口
docker logs pixel-sweetie
```

### 4. 开放端口
```bash
sudo ufw allow 3000/tcp
sudo ufw reload
```
浏览器访问 `http://服务器IP:3000` 即可。

### 5. 常用运维命令
```bash
docker compose ps          # 查看状态
docker compose logs -f     # 实时日志
docker compose restart     # 重启
docker compose down        # 停止（数据卷保留，数据不丢）
docker compose up -d --build   # 更新代码后重新构建
# 备份数据：
docker run --rm -v pixel-sweetie_pixel-data:/data -v $PWD:/backup alpine \
  cp /data/store.json /backup/store.json.bak
```

### 可选：绑定域名 + HTTPS（最简单的方式）
安装 Caddy 后新建 `/etc/caddy/Caddyfile`：
```
你的域名.com {
    reverse_proxy localhost:3000
}
```
执行 `sudo systemctl reload caddy`，Caddy 会自动申请并续期 HTTPS 证书，
之后用 `https://你的域名.com` 访问。

---

## 方案三：云服务器裸 Node + systemd（不装 Docker）

### 1. 安装 Node.js 20
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node -v   # 确认 v20.x
```

### 2. 放置项目
```bash
sudo mkdir -p /opt/pixel-sweetie
sudo cp -r ./* /opt/pixel-sweetie/
sudo useradd -r -s /usr/sbin/nologin www-data 2>/dev/null || true
sudo mkdir -p /opt/pixel-sweetie/data
sudo chown -R www-data:www-data /opt/pixel-sweetie
```

### 3. 注册系统服务
```bash
sudo cp deploy/pixel-sweetie.service /etc/systemd/system/
# 如需固定令牌，编辑该文件取消 Environment=OWNER_TOKEN 一行的注释
sudo vi /etc/systemd/system/pixel-sweetie.service
sudo systemctl daemon-reload
sudo systemctl enable --now pixel-sweetie
sudo systemctl status pixel-sweetie   # 确认 active (running)
```

### 4. 开放端口并访问
```bash
sudo ufw allow 3000/tcp && sudo ufw reload
```
访问 `http://服务器IP:3000`。更新代码后执行：
```bash
sudo systemctl restart pixel-sweetie
```

---

## 部署后验证清单

```bash
# 健康检查（应返回 {"ok":true,...}）
curl http://localhost:3000/api/health
# 读取状态（无需令牌）
curl http://localhost:3000/api/state
# 验证写权限（把 XXXX 换成你的 OWNER_TOKEN，应返回 200）
curl -X PUT http://localhost:3000/api/state \
  -H 'Content-Type: application/json' \
  -H 'x-owner-token: XXXX' \
  -d '{"mood":80}'
```
浏览器中：
1. 打开网址，确认右上角显示「访客只读」、滑块不可拖动
2. 点「主人解锁」输入令牌，确认可拖动滑块、切换场景
3. 用另一个浏览器窗口（不解锁）贴一条便条，回主人窗口确认能回复

---

## 常见问题

**Q：访客打开是空白/报错？**
A：先在服务器执行 `curl http://localhost:3000/api/health`。服务正常则多为安全组/防火墙未放行端口，需在云厂商控制台的安全组里放行 3000。

**Q：重启后状态和留言丢了？**
A：数据只在 `DATA_DIR/store.json`。Docker 方案确认用了命名卷（`docker volume ls` 能看到）；Render 免费版是临时文件系统，需要挂载 Disk 并设置 `DATA_DIR`。

**Q：主人令牌忘了？**
A：设了 `OWNER_TOKEN` 环境变量就以它为准；没设则执行 `docker logs pixel-sweetie`（或 `journalctl -u pixel-sweetie`）查看启动日志，也可直接查看 `store.json` 里的 `ownerToken`。

**Q：想换端口？**
A：修改环境变量 `PORT`（Docker 同时改 `docker-compose.yml` 的端口映射，如 `"8080:8080"` 并设 `PORT=8080`）。

**Q：如何只备份/迁移数据？**
A：复制 `store.json` 到新环境的 `DATA_DIR` 后重启即可，无需迁移其他任何东西。
