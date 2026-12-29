# 前端生产静态镜像：基于 Caddy 托管预构建的 dist/ 产物。
#
# 构建前需先准备 dist/（本地执行 `vp run build:prod` 或 `vp run build:test`；
# CI 直接复用同次构建产物或已发布的 Release ZIP，保证镜像与 ZIP 内容一致）。
#
# 构建: docker build -t longlian-oa-frontend:local .
# 运行: docker run --rm -p 8080:8080 longlian-oa-frontend:local

FROM caddy:2-alpine

ENV XDG_CONFIG_HOME=/tmp/caddy/config \
    XDG_DATA_HOME=/tmp/caddy/data

RUN addgroup -S -g 10001 appgroup && \
    adduser -S -u 10001 -G appgroup appuser

COPY Caddyfile /etc/caddy/Caddyfile
RUN caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile

COPY dist /srv
RUN test -f /srv/index.html && test -f /srv/version.json

EXPOSE 8080

USER 10001
