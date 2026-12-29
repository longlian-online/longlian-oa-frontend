# 前端生产静态镜像：基于 Static Web Server (scratch) 托管预构建的 dist/ 产物。
#
# 构建前需先准备 dist/（本地执行 `vp run build:prod` 或 `vp run build:test`；
# CI 直接复用同次构建产物或已发布的 Release ZIP，保证镜像与 ZIP 内容一致）。
#
# 构建: docker build -t longlian-oa-frontend:local .
# 运行: docker run --rm -p 8080:8080 longlian-oa-frontend:local

FROM joseluisq/static-web-server:2

COPY sws.toml /etc/sws.toml
# scratch 镜像无 shell，显式 COPY 核心入口文件在构建期拦截缺失的 dist/ 产物
COPY dist/index.html dist/version.json /srv/
COPY dist /srv

EXPOSE 8080

USER 10001:10001

CMD ["-w", "/etc/sws.toml"]
