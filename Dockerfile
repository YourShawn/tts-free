FROM node:20-bookworm
WORKDIR /app
COPY package*.json ./
RUN npm install
RUN apt-get update && apt-get install -y python3 python3-venv && rm -rf /var/lib/apt/lists/*
RUN python3 -m venv /opt/venv && /opt/venv/bin/pip install --no-cache-dir edge-tts
COPY . .
ENV PORT=8100
ENV EDGE_PYTHON=/opt/venv/bin/python
EXPOSE 8100
CMD ["node", "server.js"]
