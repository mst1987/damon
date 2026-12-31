FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Der Build ist der speicherhungrigste Moment. Die Grenze trifft im Zweifel nur
# ihn und nicht irgendeinen anderen Dienst auf dem Server.
ARG NODE_HEAP_MB=1536
RUN NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS="--max-old-space-size=${NODE_HEAP_MB}" npm run build

FROM node:22-alpine
RUN apk add --no-cache tzdata
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3200 DATEN_ORDNER=/daten
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
RUN mkdir /daten && chown node:node /daten
USER node
EXPOSE 3200
CMD ["node", "server.js"]
