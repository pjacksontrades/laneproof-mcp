FROM node:20-alpine
WORKDIR /app
COPY package.json server.js lanes-embedded.json ./
# Zero dependencies, no secrets, no build step. Starts the stdio MCP server.
ENTRYPOINT ["node", "server.js"]
