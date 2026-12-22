# Build from the repository root after Tools/package_server.sh:
#   docker build -f Backend/docker/GameServer.Dockerfile -t unique-combat-server .
FROM debian:bookworm-slim
ARG STAGE=Build-Output/LinuxServer
ARG CONFIG=Development
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates tini && rm -rf /var/lib/apt/lists/* \
 && useradd --uid 10001 --create-home uc && mkdir /run/uc && chown uc /run/uc
COPY --chown=uc:uc ${STAGE} /srv/uc
COPY Backend/docker/gameserver-entrypoint.sh Backend/docker/gameserver-health.sh /usr/local/bin/
ENV PORT=7777 UC_BUILD_CONFIG=${CONFIG} UC_HEALTH_FILE=/run/uc/health UC_MAP=/Engine/Maps/Entry UC_MODE=solo UC_MIN_PLAYERS=2
USER uc
WORKDIR /srv/uc
EXPOSE 7777/udp
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=10s --timeout=3s --start-period=90s --retries=3 CMD ["/bin/sh", "/usr/local/bin/gameserver-health.sh"]
ENTRYPOINT ["/usr/bin/tini", "--", "/bin/sh", "/usr/local/bin/gameserver-entrypoint.sh"]
