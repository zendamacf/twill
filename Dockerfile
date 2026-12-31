FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# With a token, the build sends source maps to Sentry. Without one, it skips that.
RUN --mount=type=secret,id=SENTRY_AUTH_TOKEN,env=SENTRY_AUTH_TOKEN npm run build

FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/db/migrations ./db/migrations
COPY --chmod=755 docker/entrypoint.sh ./docker/
COPY --from=build /app/lib/items.ts /app/lib/password.ts /app/lib/schema.ts ./lib/
# The scripts import Drizzle, which the standalone output does not include for it.
COPY --from=build /app/node_modules/drizzle-orm ./node_modules/drizzle-orm
USER node
EXPOSE 3000
ENTRYPOINT ["./docker/entrypoint.sh"]
CMD ["node", "server.js"]
