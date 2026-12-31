ARG BASE
FROM ${BASE}
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends gnome-shell gjs dbus dbus-bin python3-gi python3-dbus xwayland xvfb xauth libegl-mesa0 libgl1-mesa-dri gsettings-desktop-schemas dconf-gsettings-backend dconf-cli fonts-cantarell adwaita-icon-theme hicolor-icon-theme gtk-update-icon-cache at-spi2-core libwebkit2gtk-4.1-0 libayatana-appindicator3-1 libglib2.0-bin procps imagemagick x11-utils xdotool && rm -rf /var/lib/apt/lists/*
RUN useradd -m -u 1001 person && ln -s /bin/true /usr/local/bin/ownmcp-desktop
COPY share /usr/share
RUN gtk-update-icon-cache -f /usr/share/icons/hicolor && gjs --version
