# The dev tools MCP server with the full build toolchain, for hosts that are not a Codespace:
#   docker build -t allora-devtools infra/devtools
#   docker run -d -p 8790:8790 -p 8791:8791 -v allora-devtools:/data \
#     -e DEVTOOLS_PUBLIC_URL_TEMPLATE=https://{port}.your-domain.example allora-devtools
FROM node:22-bookworm
ENV DEBIAN_FRONTEND=noninteractive \
    ANDROID_HOME=/opt/android-sdk ANDROID_SDK_ROOT=/opt/android-sdk \
    NPM_PREFIX=/usr/local \
    DEVTOOLS_DATA_DIR=/data DEVTOOLS_TEMPLATES_DIR=/opt/allora-templates
WORKDIR /opt/allora-devtools
COPY install-toolchain.sh prewarm.sh ./
RUN bash install-toolchain.sh && rm -rf /var/lib/apt/lists/*
ENV JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64 PATH=/opt/android-sdk/platform-tools:$PATH
COPY . .
# Templates are installed at build time, so the first website or APK starts from ready node_modules.
RUN bash prewarm.sh
EXPOSE 8790 8791
VOLUME /data
CMD ["node", "server.mjs"]
