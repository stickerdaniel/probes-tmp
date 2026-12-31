#!/usr/bin/env bash
set -euo pipefail
release=https://releases.ubuntu.com/26.04
image=ubuntu-26.04.1-desktop-amd64.iso
curl -fsS --retry 3 -o "$image" "$release/$image"
curl -fsS "$release/SHA256SUMS" | grep "[ *]$image\$" | sha256sum -c
mkdir -p iso && sudo mount -o loop,ro "$image" iso
cp iso/casper/vmlinuz iso/casper/initrd .
cat iso/casper/install-sources.yaml | grep -E 'id:|default' || true
sudo umount iso
secret=$(openssl passwd -6 round)
cat > user-data <<YAML
#cloud-config
autoinstall:
  version: 1
  source: {id: ubuntu-desktop-minimal}
  identity: {hostname: round, username: round, password: "$secret"}
  ssh: {install-server: true, allow-pw: true}
  updates: security
  storage: {layout: {name: direct}}
  late-commands:
    - echo 'round ALL=(ALL) NOPASSWD:ALL' > /target/etc/sudoers.d/round
    - curtin in-target -- systemctl enable ssh
  shutdown: poweroff
YAML
printf 'instance-id: round\n' > meta-data
cloud-localds seed.img user-data meta-data
qemu-img create -q -f qcow2 disk.qcow2 30G
cp /usr/share/OVMF/OVMF_VARS_4M.fd vars.fd
