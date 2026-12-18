# 前端生产静态镜像：基于 Caddy 托管预构建的 dist/ 产物。
#
# 构建前需先准备 dist/（本地执行 `vp run build`，CI 直接解压同次发布的 Release ZIP，
# 保证镜像与 ZIP 内的静态资源和 version.json 完全一致）。
#
# 构建: docker build -t longlian-oa-frontend:local .
# 运行: docker run --rm -p 8080:80 longlian-oa-frontend:local

FROM caddy:2-alpine

COPY Caddyfile /etc/caddy/Caddyfile
RUN caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
COPY dist /srv

EXPOSE 80
