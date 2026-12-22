# Superseded by Backend/docker/GameServer.Dockerfile (graceful stop, health check, match settings). Kept for reference.
# Build context: the staged LinuxServer folder produced by Tools/build_linux_server.sh
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/* && useradd -m uc
COPY --chown=uc . /srv/uc
USER uc
EXPOSE 7777/udp
ENTRYPOINT ["/srv/uc/UniqueCombatServer.sh", "-log", "-port=7777"]
