ARG RELEASE
FROM ubuntu:${RELEASE}
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends gnome-shell dbus dbus-bin python3-gi python3-dbus gir1.2-gtk-3.0 xwayland libegl-mesa0 libgl1-mesa-dri gsettings-desktop-schemas dconf-gsettings-backend dconf-cli fonts-dejavu-core adwaita-icon-theme at-spi2-core libwebkit2gtk-4.1-0 libayatana-appindicator3-1 xvfb xauth x11-utils gir1.2-atspi-2.0 libglib2.0-bin procps && rm -rf /var/lib/apt/lists/*
RUN useradd -m person
