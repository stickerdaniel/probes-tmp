set -eu
export DEBIAN_FRONTEND=noninteractive
sudo apt-get update -qq
echo 'lightdm shared/default-x-display-manager select /usr/sbin/gdm3' | sudo debconf-set-selections
sudo apt-get install -y -qq curl > /dev/null
curl -fsSL -o /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
sudo -E apt-get install -y -qq /tmp/chrome.deb xfce4 xfce4-notifyd thunar lightdm lightdm-gtk-greeter orca speech-dispatcher espeak-ng nautilus > /dev/null
mkdir -p ~/.config && echo yes > ~/.config/gnome-initial-setup-done
sudo systemctl disable --now apt-daily.timer apt-daily-upgrade.timer unattended-upgrades || true
sudo apt-get remove -y -qq update-notifier > /dev/null || true
cat /etc/X11/default-display-manager
dpkg-query -W google-chrome-stable xfce4 lightdm orca gdm3 gnome-shell
sync
