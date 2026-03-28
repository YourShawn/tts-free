# Edge TTS Studio（成品）

一个可直接部署到服务器的免费配音网站（基于 edge-tts）：

- 多声音选择
- 语速 / 音调调节
- 风格预设（一键套用）
- 在线试听
- 音频下载（MP3/WAV）

## 启动

```bash
cd /Users/juzi/Project/Shawn/workplace/microsoft-tts-studio
npm install
python3 -m pip install --user edge-tts
npm start
```

默认端口：`8091`

## 服务器常驻（PM2）

```bash
npm i -g pm2
cd /Users/juzi/Project/Shawn/workplace/microsoft-tts-studio
pm2 start server.js --name edge-tts-studio
pm2 save
pm2 startup
```

## Nginx 反代（示例）

```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://127.0.0.1:8091;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## API

- `GET /api/health`
- `GET /api/voices?locale=zh-CN&q=yun`
- `POST /api/synthesize`

请求体示例：

```json
{
  "text": "你好，这是测试",
  "voiceName": "zh-CN-YunxiNeural",
  "rate": -8,
  "pitch": -6,
  "format": "mp3_24k"
}
```
