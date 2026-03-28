# Quick Start

## Option A: Bare Metal (Ubuntu)
```bash
apt update && apt install -y nodejs npm python3 python3-venv
git clone https://github.com/YourShawn/tts-free.git
cd tts-free
npm install
python3 -m venv .venv
. .venv/bin/activate
pip install edge-tts
cp .env.example .env
sed -i 's#^EDGE_PYTHON=.*#EDGE_PYTHON=.venv/bin/python#' .env
npm start
```
Open: http://SERVER_IP:8100

## Option B: Docker
```bash
docker compose up -d --build
```
Open: http://SERVER_IP:8100
